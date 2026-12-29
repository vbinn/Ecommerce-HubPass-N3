'use strict';
const { after, before, beforeEach, describe, it } = require('node:test');
const assert = require('node:assert/strict');
const db = require('../src/db');
const clock = require('../src/clock');
const { Client, form, freshDb, goTo, paidBooking, start } = require('./helper');

let stop;
before(async () => { stop = await start(); });
after(() => stop?.());
beforeEach(freshDb);

describe('F14 - Sinh mã xác thực cho booking', () => {
  it('SA01 - Booking chưa thanh toán không có mã truy cập', async () => {
    const client = await Client.as('khach');
    const response = await client.post('/book', form());
    assert.equal(response.status, 302);
    assert.match(response.location, /^\/pay\/[^/]+$/);

    const paymentCode = response.location.split('/').at(-1);
    const booking = db.q1(
      `SELECT b.id, b.status, b.payment_status
       FROM bookings b JOIN payments p ON p.ref_id = b.id
       WHERE p.code = ? AND p.ref_type = 'booking' AND p.purpose = 'BOOKING'`,
      [paymentCode]
    );
    assert.ok(booking, 'Phải tìm thấy booking vừa tạo');
    assert.equal(booking.status, 'PENDING_PAYMENT');
    assert.equal(booking.payment_status, 'UNPAID');

    const count = db.val('SELECT COUNT(*) FROM access_codes WHERE booking_id = ?', [booking.id]);
    assert.equal(count, 0, 'Booking chưa thanh toán không được cấp mã truy cập');
  });

  it('SA02 - Thanh toán thiếu 1 đồng không được cấp mã truy cập', async () => {
    const client = await Client.as('khach');
    const response = await client.post('/book', form());
    assert.equal(response.status, 302);
    assert.match(response.location, /^\/pay\/[^/]+$/);

    const payment = db.q1(
      `SELECT id, code, ref_id, amount FROM payments
       WHERE code = ? AND ref_type = 'booking' AND purpose = 'BOOKING'`,
      [response.location.split('/').at(-1)]
    );
    assert.ok(payment && payment.amount > 1, 'Khoản thanh toán phải lớn hơn 1 đồng');

    const webhook = await client.webhook({
      id: 14002, transferType: 'in', transferAmount: payment.amount - 1, code: payment.code
    });
    assert.equal(webhook.status, 200);
    assert.equal(webhook.json().result, 'UNDERPAID');

    const booking = db.q1('SELECT status, payment_status FROM bookings WHERE id = ?', [payment.ref_id]);
    assert.equal(booking.status, 'PENDING_PAYMENT');
    assert.equal(booking.payment_status, 'UNDERPAID');
    assert.equal(db.val('SELECT status FROM payments WHERE id = ?', [payment.id]), 'UNDERPAID');

    const count = db.val('SELECT COUNT(*) FROM access_codes WHERE booking_id = ?', [payment.ref_id]);
    assert.equal(count, 0, 'Booking thanh toán thiếu không được cấp mã truy cập');
  });

  it('SA03 - Thanh toán đủ được cấp đúng một mã ACTIVE', async () => {
    const client = await Client.as('khach');
    const response = await client.post('/book', form());
    assert.equal(response.status, 302);
    assert.match(response.location, /^\/pay\/[^/]+$/);

    const payment = db.q1(
      `SELECT code, ref_id, amount FROM payments
       WHERE code = ? AND ref_type = 'booking' AND purpose = 'BOOKING'`,
      [response.location.split('/').at(-1)]
    );
    assert.ok(payment && payment.amount > 0, 'Khoản thanh toán phải lớn hơn 0 đồng');

    const webhook = await client.webhook({
      id: 14003, transferType: 'in', transferAmount: payment.amount, code: payment.code
    });
    assert.equal(webhook.status, 200);
    assert.equal(webhook.json().result, 'PAID');

    const booking = db.q1('SELECT status, payment_status FROM bookings WHERE id = ?', [payment.ref_id]);
    assert.equal(booking.status, 'CONFIRMED');
    assert.equal(booking.payment_status, 'PAID');

    const codes = db.q('SELECT code, status FROM access_codes WHERE booking_id = ?', [payment.ref_id]);
    assert.equal(codes.length, 1, 'Booking thanh toán đủ phải được cấp đúng một mã');
    assert.equal(codes[0].status, 'ACTIVE');
    assert.match(codes[0].code, /^[A-HJ-NP-Z2-9]{8}$/);
  });

  it('SA04 - Webhook gửi lặp không cấp thêm mã hoặc cộng tiền hai lần', async () => {
    const client = await Client.as('khach');
    const response = await client.post('/book', form());
    assert.equal(response.status, 302);
    assert.match(response.location, /^\/pay\/[^/]+$/);

    const payment = db.q1(
      `SELECT id, code, ref_id, amount FROM payments
       WHERE code = ? AND ref_type = 'booking' AND purpose = 'BOOKING'`,
      [response.location.split('/').at(-1)]
    );
    assert.ok(payment && payment.amount > 0, 'Khoản thanh toán phải lớn hơn 0 đồng');

    const payload = {
      id: 14004, transferType: 'in', transferAmount: payment.amount, code: payment.code
    };
    const readCodes = () => db.q(
      'SELECT id, code, status FROM access_codes WHERE booking_id = ?', [payment.ref_id]
    );
    function assertPaidOnce() {
      assert.equal(db.val('SELECT paid_amount FROM payments WHERE id = ?', [payment.id]), payment.amount);
      assert.equal(db.val('SELECT paid_amount FROM bookings WHERE id = ?', [payment.ref_id]), payment.amount);
    }

    const first = await client.webhook(payload);
    assert.equal(first.status, 200);
    assert.equal(first.json().result, 'PAID');
    const originalCodes = readCodes();
    assert.equal(originalCodes.length, 1);
    assert.equal(originalCodes[0].status, 'ACTIVE');
    assertPaidOnce();

    const repeated = await client.webhook(payload);
    assert.equal(repeated.status, 200);
    assert.equal(repeated.json().result, 'DUPLICATE');
    const currentCodes = readCodes();
    assert.equal(currentCodes.length, 1);
    assert.deepEqual(currentCodes, originalCodes, 'ID, nội dung và trạng thái mã phải giữ nguyên');
    assertPaidOnce();
  });
});

// QR vé hiện tại dùng phiên bản 2 (25 × 25 ô), mức M, chế độ byte.
function decodeTicketSvg(svg, expectedMask) {
  const grid = Array.from({ length: 25 }, () => Array(25).fill(0));
  // Mỗi đoạn path là một dải ô đen. Bỏ viền trắng rộng 4 ô.
  for (const [, x, y, width, scale] of svg.matchAll(/M(\d+),(\d+)h(\d+)v(\d+)h-\3z/g)) {
    const col = x / scale - 4;
    grid[y / scale - 4].fill(1, col, col + width / scale);
  }

  // Đọc 15 bit định dạng để chọn đúng một trong 8 mặt nạ QR mức M.
  const vertical = grid.slice(18).reverse().map(row => row[8]);
  const format = parseInt(vertical.concat(grid[8].slice(17)).join(''), 2);
  const mask = [0x5412, 0x5125, 0x5e7c, 0x5b4b, 0x45f9, 0x40ce, 0x4f97, 0x4aa0].indexOf(format);
  assert.notEqual(mask, -1, 'Không đọc được định dạng QR mức M');
  if (expectedMask !== undefined) assert.equal(mask, expectedMask, 'SVG phải dùng đúng mặt nạ mẫu');

  // Đọc từ góc phải dưới theo từng cặp cột. Nửa phải đã đủ chứa 16 byte của vé.
  let bits = '';
  let up = true;
  for (let right = 24; right >= 10; right -= 2) {
    for (let i = 0; i < 25; i++) {
      const r = up ? 24 - i : i;
      for (const c of [right, right - 1]) {
        // Bỏ hàng đồng bộ, vùng định vị và vùng căn chỉnh.
        if (r === 6 || (r < 9 && c >= 17)) continue;
        if (r >= 16 && r <= 20 && c >= 16 && c <= 20) continue;
        const product = r * c;
        const sum = product % 2 + product % 3;
        const flip = [
          (r + c) % 2 === 0, r % 2 === 0, c % 3 === 0, (r + c) % 3 === 0,
          (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
          sum === 0, sum % 2 === 0, ((r + c) % 2 + product % 3) % 2 === 0
        ];
        bits += grid[r][c] ^ Number(flip[mask]);
      }
    }
    up = !up;
  }

  assert.equal(bits.slice(0, 4), '0100', 'QR phải dùng chế độ byte');
  const length = parseInt(bits.slice(4, 12), 2);
  assert.equal(length, 16, 'Vé gồm tiền tố HUBPASS: và mã 8 ký tự');
  const bytes = bits.slice(12, 12 + length * 8).match(/.{8}/g);
  return Buffer.from(bytes.map(byte => parseInt(byte, 2))).toString('utf8');
}

describe('F15 - Mã QR xác thực', () => {
  it('Giải mã đúng SVG vé với đủ 8 mặt nạ QR', () => {
    const { toSvg } = require('../src/qr');
    // Chỉ số của mỗi mẫu là mặt nạ kỳ vọng trong các bit định dạng SVG.
    const samples = [
      'HUBPASS:TEST2488', 'HUBPASS:TEST2223', 'HUBPASS:TEST2235', 'HUBPASS:TEST2254',
      'HUBPASS:TEST2244', 'HUBPASS:TEST2233', 'HUBPASS:TEST2222', 'HUBPASS:TEST2269'
    ];
    for (const [mask, payload] of samples.entries()) {
      assert.equal(decodeTicketSvg(toSvg(payload), mask), payload);
    }
  });

  it('SA05 - QR trên vé chứa đúng mã ACTIVE của booking đã thanh toán', async () => {
    const client = await Client.as('khach');
    const booking = await paidBooking(client);
    assert.equal(booking.payment_status, 'PAID');
    const code = db.val("SELECT code FROM access_codes WHERE booking_id = ? AND status = 'ACTIVE'", [booking.id]);
    assert.ok(code, 'Booking phải có mã ACTIVE');

    const page = await client.get(`/me/bookings/${booking.code}`);
    assert.equal(page.status, 200);
    const ticket = page.text.match(/<div class="qr">\s*(<svg\b[\s\S]*?<\/svg>)/);
    assert.ok(ticket, 'Không tìm thấy SVG trong vùng QR của vé');
    assert.equal(decodeTicketSvg(ticket[1]), `HUBPASS:${code}`);
  });

  it('SA06 - Booking chưa thanh toán không hiển thị QR hoặc mã truy cập', async () => {
    const owner = await Client.as('khach');
    const response = await owner.post('/book', form());
    assert.equal(response.status, 302);
    assert.match(response.location, /^\/pay\/[^/]+$/);

    const booking = db.q1(
      `SELECT b.code, b.status, b.payment_status
       FROM bookings b JOIN payments p ON p.ref_id = b.id
       WHERE p.code = ? AND p.ref_type = 'booking' AND p.purpose = 'BOOKING'`,
      [response.location.split('/').at(-1)]
    );
    assert.ok(booking);
    assert.equal(booking.status, 'PENDING_PAYMENT');
    assert.equal(booking.payment_status, 'UNPAID');

    const page = await owner.get(`/me/bookings/${booking.code}`);
    assert.equal(page.status, 200);
    assert.ok(page.text.includes(`href="${response.location}"`), 'Chủ đơn vẫn có liên kết thanh toán');

    // Chỉ kiểm tra vùng mã trên vé để không nhầm với QR chuyển khoản.
    const stub = page.text.match(/<div class="stub">([\s\S]*?)<\/div>\s*<\/div>\s*<div class="split/);
    assert.ok(stub, 'Phải tìm thấy vùng mã trên vé');
    assert.match(stub[1], /Chưa có mã vào phòng/);
    assert.doesNotMatch(stub[1], /class="(?:qr|codebox)"|<svg\b|<img\b/i);
    assert.doesNotMatch(page.text, /HUBPASS:/i);
  });

  it('SA07 - Chủ đơn đã thanh toán thấy đúng mã chữ và QR truy cập trên vé', async () => {
    const owner = await Client.as('khach');
    const booking = await paidBooking(owner);
    assert.equal(booking.status, 'CONFIRMED');
    assert.equal(booking.payment_status, 'PAID');

    const code = db.val("SELECT code FROM access_codes WHERE booking_id = ? AND status = 'ACTIVE'", [booking.id]);
    assert.ok(code, 'Booking phải có mã ACTIVE');

    const page = await owner.get('/me/bookings/' + booking.code);
    assert.equal(page.status, 200);

    // Chỉ lấy mã trong phần vé vào phòng, tránh chọn QR thanh toán.
    const stub = page.text.match(/<div class="stub">([\s\S]*?)<\/div>\s*<\/div>\s*<div class="split/);
    assert.ok(stub, 'Không tìm thấy vùng mã trên vé');
    const printed = stub[1].match(/<div class="codebox">([^<]+)<\/div>/);
    assert.ok(printed, 'Vé phải hiển thị mã xác thực dạng chữ');
    assert.equal(printed[1].trim(), code);

    const qr = stub[1].match(/<div class="qr">\s*(<svg\b[\s\S]*?<\/svg>)/);
    assert.ok(qr, 'Vé phải hiển thị QR truy cập');
    assert.equal(decodeTicketSvg(qr[1]), 'HUBPASS:' + code);
  });

  it('SA08 - Chỉ chủ đơn được xem thông tin booking và QR truy cập', async () => {
    const owner = await Client.as('khach');
    const other = await Client.as('khach2');
    const booking = await paidBooking(owner);
    assert.equal(booking.payment_status, 'PAID');
    const code = db.val("SELECT code FROM access_codes WHERE booking_id = ? AND status = 'ACTIVE'", [booking.id]);
    assert.ok(code, 'Booking phải có mã ACTIVE');

    const url = '/me/bookings/' + booking.code;
    const page = await owner.get(url);
    assert.equal(page.status, 200);
    const qr = page.text.match(/<div class="qr">\s*(<svg\b[\s\S]*?<\/svg>)/);
    assert.ok(qr, 'Chủ đơn phải xem được QR');
    assert.equal(decodeTicketSvg(qr[1]), 'HUBPASS:' + code);

    // ownBooking() trả 404 để không tiết lộ sự tồn tại của đơn khách khác.
    const denied = await other.get(url);
    assert.equal(denied.status, 404);
    assert.ok(!denied.text.includes(booking.code), 'Phản hồi không được lộ mã booking');
    assert.ok(!denied.text.includes(booking.customer_name), 'Phản hồi không được lộ tên chủ đơn');
    assert.ok(!denied.text.includes(code), 'Phản hồi không được lộ mã truy cập');
    assert.ok(!denied.text.includes(qr[1]), 'Phản hồi không được chứa QR của chủ đơn');
    assert.doesNotMatch(denied.text, /class="(?:ticket|qr|codebox)"|HUBPASS:/);
  });

  it('SA09 - Booking hoàn tất không còn hiển thị QR và mã truy cập cũ', async () => {
    const owner = await Client.as('khach');
    const booking = await paidBooking(owner);
    assert.equal(booking.payment_status, 'PAID');
    const access = db.q1("SELECT id, code FROM access_codes WHERE booking_id = ? AND status = 'ACTIVE'", [booking.id]);
    assert.ok(access, 'Booking phải có mã ACTIVE');

    const staff = await Client.as('letan');
    const status = () => db.val('SELECT status FROM bookings WHERE id = ?', [booking.id]);
    goTo(clock.fromDb(booking.start_at));
    await staff.post('/staff/checkin', { code: 'HUBPASS:' + access.code });
    assert.equal(status(), 'IN_USE');

    const url = '/me/bookings/' + booking.code;
    const beforeCheckout = await owner.get(url);
    assert.equal(beforeCheckout.status, 200);
    const qr = beforeCheckout.text.match(/<div class="qr">\s*(<svg\b[\s\S]*?<\/svg>)/);
    assert.ok(qr, 'Vé phải hiển thị QR trước khi checkout');
    assert.equal(decodeTicketSvg(qr[1]), 'HUBPASS:' + access.code);

    goTo(clock.fromDb(booking.end_at));
    await staff.post('/staff/booking/' + booking.code + '/checkout');
    assert.equal(status(), 'COMPLETED');
    assert.equal(db.val('SELECT status FROM access_codes WHERE id = ?', [access.id]), 'REVOKED');

    const afterCheckout = await owner.get(url);
    assert.equal(afterCheckout.status, 200);
    assert.match(afterCheckout.text, /Vé không còn hiệu lực/);
    assert.doesNotMatch(afterCheckout.text, /class="(?:qr|codebox)"|HUBPASS:/);
    assert.ok(!afterCheckout.text.includes(qr[1]), 'Vé vẫn chứa QR cũ');
    assert.ok(!afterCheckout.text.includes(access.code), 'Trang chi tiết vẫn chứa mã cũ');
  });

  it('SA10 - Hai booking của cùng khách hiển thị đúng mã QR riêng biệt', async () => {
    const owner = await Client.as('khach');
    const morning = await paidBooking(owner, { start: '10:00', hours: '2' });
    const afternoon = await paidBooking(owner, { start: '14:00', hours: '2' });
    assert.notEqual(morning.id, afternoon.id);
    assert.ok(morning.end_at < afternoon.start_at, 'Hai khung giờ phải tách biệt');

    function activeCode(booking) {
      assert.equal(booking.status, 'CONFIRMED');
      assert.equal(booking.payment_status, 'PAID');
      const codes = db.q("SELECT code FROM access_codes WHERE booking_id = ? AND status = 'ACTIVE'", [booking.id]);
      assert.equal(codes.length, 1, 'Mỗi booking phải có đúng một mã ACTIVE');
      return codes[0].code;
    }

    const morningCode = activeCode(morning);
    const afternoonCode = activeCode(afternoon);
    assert.notEqual(morningCode, afternoonCode);

    async function checkTicket(booking, expectedCode, otherCode) {
      const page = await owner.get('/me/bookings/' + booking.code);
      assert.equal(page.status, 200);
      const stub = page.text.match(/<div class="stub">([\s\S]*?)<\/div>\s*<\/div>\s*<div class="split/);
      assert.ok(stub, 'Không tìm thấy vùng mã trên vé');
      const qr = stub[1].match(/<svg\b[\s\S]*?<\/svg>/g);
      assert.equal(qr?.length, 1, 'Mỗi vé phải hiển thị đúng một QR truy cập');
      assert.equal(decodeTicketSvg(qr[0]), 'HUBPASS:' + expectedCode);
      assert.ok(stub[1].includes(expectedCode), 'Vé thiếu mã chữ của booking');
      assert.ok(!stub[1].includes(otherCode), 'Vé hiển thị nhầm mã của booking còn lại');
    }

    await checkTicket(morning, morningCode, afternoonCode);
    await checkTicket(afternoon, afternoonCode, morningCode);
  });
});

describe('F16 - Check-in', () => {
  it('SA11 - Check-in hợp lệ đúng giờ bắt đầu booking', async (t) => {
    const booking = await paidBooking(await Client.as('khach'));
    assert.equal(booking.status, 'CONFIRMED');
    assert.equal(booking.payment_status, 'PAID');
    assert.equal(booking.checkin_at, null);

    const access = db.q1("SELECT id, code FROM access_codes WHERE booking_id = ? AND status = 'ACTIVE'", [booking.id]);
    assert.ok(access, 'Booking phải có mã ACTIVE');
    const staff = await Client.as('letan');

    // Giữ nguyên giây mô phỏng trong lúc lấy CSRF và gửi yêu cầu check-in.
    const now = Date.now();
    t.mock.method(Date, 'now', () => now);
    goTo(clock.fromDb(booking.start_at));
    await staff.post('/staff/checkin', { code: access.code });

    const updated = db.q1('SELECT status, checkin_at FROM bookings WHERE id = ?', [booking.id]);
    assert.equal(updated.status, 'IN_USE');
    assert.equal(updated.checkin_at, booking.start_at);

    const log = db.q1('SELECT booking_id, action, result FROM checkin_logs WHERE access_code_id = ?', [access.id]);
    assert.ok(log, 'Phải ghi nhật ký check-in cho mã vừa sử dụng');
    assert.equal(log.booking_id, booking.id);
    assert.equal(log.action, 'CHECKIN');
    assert.equal(log.result, 'OK');
  });

  it('SA12 - Từ chối check-in bằng mã không tồn tại và giữ nguyên mã ACTIVE', async () => {
    const booking = await paidBooking(await Client.as('khach'));
    assert.equal(booking.status, 'CONFIRMED');
    assert.equal(booking.payment_status, 'PAID');
    const activeCodes = () => db.q("SELECT * FROM access_codes WHERE booking_id = ? AND status = 'ACTIVE'", [booking.id]);
    const original = activeCodes();
    assert.equal(original.length, 1);
    const invalidCode = original[0].code === 'ABCD2345' ? 'WXYZ6789' : 'ABCD2345';
    assert.equal(db.val('SELECT COUNT(*) FROM access_codes WHERE code = ?', [invalidCode]), 0);

    const staff = await Client.as('letan');
    goTo(clock.fromDb(booking.start_at));
    const lastId = db.val('SELECT COALESCE(MAX(id), 0) FROM checkin_logs');
    const response = await staff.post('/staff/checkin', { code: invalidCode });
    assert.equal(response.status, 302);
    assert.equal(response.location, '/staff');
    const page = await staff.get(response.location);
    assert.equal(page.status, 200);
    assert.match(page.text, /Mã không tồn tại/);

    const updated = db.q1('SELECT status, checkin_at FROM bookings WHERE id = ?', [booking.id]);
    assert.equal(updated.status, 'CONFIRMED');
    assert.equal(updated.checkin_at, null);
    assert.deepEqual(activeCodes(), original);

    // Mã không tồn tại nên nhật ký không gắn với booking hay mã hợp lệ.
    const logs = db.q('SELECT action, result, reason FROM checkin_logs WHERE id > ?', [lastId]);
    assert.equal(logs.length, 1);
    assert.equal(logs[0].action, 'CHECKIN');
    assert.equal(logs[0].result, 'DENIED');
    assert.ok(logs[0].reason.includes(invalidCode));
  });

  async function checkInEarly(t, earlyMs) {
    const booking = await paidBooking(await Client.as('khach'));
    assert.equal(booking.status, 'CONFIRMED');
    assert.equal(booking.payment_status, 'PAID');
    const { code } = db.q1("SELECT code FROM access_codes WHERE booking_id = ? AND status = 'ACTIVE'", [booking.id]);
    const staff = await Client.as('letan');
    const frozen = Date.now();
    t.mock.method(Date, 'now', () => frozen);
    const target = clock.fromDb(booking.start_at).minus(earlyMs);
    goTo(target);
    const expectedTime = clock.toDb(target);
    assert.equal(clock.nowDb(), expectedTime);
    const response = await staff.post('/staff/checkin', { code });
    assert.equal(response.status, 302);
    const updated = db.q1('SELECT status, checkin_at FROM bookings WHERE id = ?', [booking.id]);
    return { updated, expectedTime, location: response.location };
  }

  it('SA13 - Từ chối check-in sớm 10 phút 1 giây', async (t) => {
    const { updated, location } = await checkInEarly(t, 10 * clock.MIN + 1000);
    assert.deepEqual({ ...updated }, { status: 'CONFIRMED', checkin_at: null });
    assert.equal(location, '/staff');
  });

  it('SA14 - Cho phép check-in sớm đúng 10 phút', async (t) => {
    const { updated, expectedTime } = await checkInEarly(t, 10 * clock.MIN);
    assert.equal(updated.status, 'IN_USE');
    assert.equal(updated.checkin_at, expectedTime);
  });

  it('SA15 - Booking thanh toán thiếu không được check-in', async () => {
    const owner = await Client.as('khach');
    const response = await owner.post('/book', form());
    const payment = db.q1('SELECT * FROM payments WHERE code = ?', [response.location.split('/').at(-1)]);
    const webhook = await owner.webhook({
      id: 16015, transferType: 'in', transferAmount: payment.amount - 1, code: payment.code
    });
    assert.equal(webhook.json().result, 'UNDERPAID');
    assert.equal(db.val('SELECT status FROM payments WHERE id = ?', [payment.id]), 'UNDERPAID');
    const readBooking = () => db.q1('SELECT * FROM bookings WHERE id = ?', [payment.ref_id]);
    const b = readBooking();
    assert.equal(b.payment_status, 'UNDERPAID');
    assert.equal(b.status, 'PENDING_PAYMENT');
    assert.equal(db.val('SELECT COUNT(*) FROM access_codes WHERE booking_id = ?', [b.id]), 0);
    const staff = await Client.as('letan');
    goTo(clock.fromDb(b.start_at));
    const path = '/staff/booking/' + b.code;
    const denied = await staff.post(path + '/checkin', {});
    assert.equal(denied.location, path);
    assert.match((await staff.get(path)).text, /Đơn chưa có mã hợp lệ/);
    assert.equal(readBooking().status, 'PENDING_PAYMENT');
    assert.equal(readBooking().checkin_at, null);

    // Giả lập dữ liệu không nhất quán chỉ trên DB test để đi tới chốt kiểm tra thanh toán.
    assert.equal(require('../src/config').TESTING, true);
    db.x("UPDATE bookings SET status='CONFIRMED' WHERE id=?", [b.id]);
    const code = 'SAF5TEST';
    db.insert('access_codes', { booking_id: b.id, code, status: 'ACTIVE',
      valid_from: b.start_at, valid_until: b.end_at, created_at: clock.nowDb() });
    const result = await staff.post('/staff/checkin', { code });
    assert.equal(result.location, '/staff');
    const log = db.q1('SELECT action, result, reason FROM checkin_logs WHERE booking_id=? ORDER BY id DESC LIMIT 1', [b.id]);
    assert.deepEqual({ ...log }, { action: 'CHECKIN', result: 'DENIED', reason: 'Đơn chưa thanh toán đủ.' });
    assert.equal(readBooking().status, 'CONFIRMED');
    assert.equal(readBooking().checkin_at, null);
  });

  it('SA16 - Từ chối check-in trùng tại quầy và giữ nguyên giờ check-in đầu tiên', async () => {
    const booking = await paidBooking(await Client.as('khach'));
    assert.equal(booking.status, 'CONFIRMED');
    assert.equal(booking.payment_status, 'PAID');
    const { code } = db.q1("SELECT code FROM access_codes WHERE booking_id = ? AND status = 'ACTIVE'", [booking.id]);
    const readBooking = () => db.q1('SELECT status, checkin_at FROM bookings WHERE id = ?', [booking.id]);
    const staff = await Client.as('letan');
    const startAt = clock.fromDb(booking.start_at);
    goTo(startAt);
    const first = await staff.post('/staff/checkin', { code });
    assert.equal(first.status, 302);
    assert.equal(first.location, '/staff/booking/' + booking.code);
    const initial = readBooking();
    assert.equal(initial.status, 'IN_USE');
    assert.ok(initial.checkin_at);

    // Quét lại tại quầy sau một phút, tách biệt với luồng mở lại cửa IoT.
    goTo(startAt.plus(clock.MIN));
    assert.notEqual(clock.nowDb(), initial.checkin_at);
    const second = await staff.post('/staff/checkin', { code });
    assert.equal(second.status, 302);
    assert.equal(second.location, '/staff');
    const updated = readBooking();
    assert.equal(updated.status, 'IN_USE');
    assert.equal(updated.checkin_at, initial.checkin_at);

    const logs = db.q("SELECT result, reason FROM checkin_logs WHERE booking_id = ? AND action = 'CHECKIN' ORDER BY id", [booking.id]);
    assert.deepEqual(logs.map(log => log.result), ['OK', 'DENIED']);
    assert.match(logs[1].reason, /Đơn đã check-in lúc/);
  });

  it('SA17 - Từ chối check-in bằng mã đã thu hồi trong khung giờ hợp lệ', async () => {
    const access = require('../src/services/access');
    const booking = await paidBooking(await Client.as('khach'));
    assert.equal(booking.status, 'CONFIRMED');
    assert.equal(booking.payment_status, 'PAID');
    const active = access.activeCode('booking', booking.id);
    assert.equal(active.status, 'ACTIVE');
    access.revokeFor('booking', booking.id, 'Thu hồi mã trong SA17');
    assert.equal(db.val('SELECT status FROM access_codes WHERE id = ?', [active.id]), 'REVOKED');

    const staff = await Client.as('letan');
    goTo(clock.fromDb(booking.start_at));
    const now = clock.nowDb();
    assert.ok(active.valid_from <= now && now <= active.valid_until);
    const response = await staff.post('/staff/checkin', { code: active.code });
    assert.equal(response.status, 302);
    assert.equal(response.location, '/staff');

    const updated = db.q1('SELECT status, checkin_at FROM bookings WHERE id = ?', [booking.id]);
    assert.equal(updated.status, 'CONFIRMED');
    assert.equal(updated.checkin_at, null);
    const logs = db.q(
      "SELECT result, reason FROM checkin_logs WHERE booking_id = ? AND access_code_id = ? AND action = 'CHECKIN'",
      [booking.id, active.id]
    );
    assert.equal(logs.length, 1);
    assert.equal(logs[0].result, 'DENIED');
    assert.equal(logs[0].reason, 'Mã đã bị thu hồi hoặc không còn hiệu lực.');
  });

  it('SA18 - Từ chối check-in sau valid_until đúng 1 giây', async (t) => {
    const access = require('../src/services/access');
    const booking = await paidBooking(await Client.as('khach'));
    assert.equal(booking.payment_status, 'PAID');
    const active = access.activeCode('booking', booking.id);
    assert.equal(active.status, 'ACTIVE');

    const frozen = Date.now();
    t.mock.method(Date, 'now', () => frozen);
    const target = clock.fromDb(active.valid_until).plus(1000);
    clock.setOffset(target - frozen);
    assert.equal(clock.nowDb(), clock.toDb(target));

    // Gọi trực tiếp service để tránh xử lý NO_SHOW trước khi kiểm tra hạn mã.
    const readBooking = () => db.q1('SELECT status, checkin_at FROM bookings WHERE id = ?', [booking.id]);
    assert.equal(readBooking().status, 'CONFIRMED');
    const reason = 'Mã đã hết hiệu lực (quá giờ sử dụng).';
    assert.throws(() => access.checkIn(active.code), { message: reason });
    const updated = readBooking();
    assert.equal(updated.status, 'CONFIRMED');
    assert.equal(updated.checkin_at, null);

    const logs = db.q(
      "SELECT result, reason, at FROM checkin_logs WHERE booking_id = ? AND access_code_id = ? AND action = 'CHECKIN'",
      [booking.id, active.id]
    );
    assert.equal(logs.length, 1);
    assert.equal(logs[0].result, 'DENIED');
    assert.equal(logs[0].reason, reason);
    assert.equal(logs[0].at, clock.toDb(target));
  });

  it('SA19 - Từ chối check-in khi phòng bảo trì và giữ nguyên mã ACTIVE', async () => {
    const access = require('../src/services/access');
    const booking = await paidBooking(await Client.as('khach'));
    assert.equal(booking.status, 'CONFIRMED');
    assert.equal(booking.payment_status, 'PAID');
    const active = access.activeCode('booking', booking.id);
    assert.equal(active.status, 'ACTIVE');

    assert.equal(require('../src/config').TESTING, true);
    db.x("UPDATE rooms SET status = 'MAINTENANCE' WHERE id = ?", [booking.room_id]);
    assert.equal(db.val('SELECT status FROM rooms WHERE id = ?', [booking.room_id]), 'MAINTENANCE');
    goTo(clock.fromDb(booking.start_at));
    const now = clock.nowDb();
    assert.ok(active.valid_from <= now && now <= active.valid_until);

    const reason = 'Phòng đang bảo trì, vui lòng gặp lễ tân để đổi phòng.';
    assert.throws(() => access.checkIn(active.code), { message: reason });
    const updated = db.q1('SELECT status, checkin_at FROM bookings WHERE id = ?', [booking.id]);
    assert.equal(updated.status, 'CONFIRMED');
    assert.equal(updated.checkin_at, null);
    assert.deepEqual(access.activeCode('booking', booking.id), active);

    const logs = db.q(
      "SELECT result, reason FROM checkin_logs WHERE booking_id = ? AND access_code_id = ? AND action = 'CHECKIN'",
      [booking.id, active.id]
    );
    assert.equal(logs.length, 1);
    assert.equal(logs[0].result, 'DENIED');
    assert.equal(logs[0].reason, reason);
  });

  it('SA20 - Tạm khóa sau 5 lần bị từ chối và mở lại khi còn dưới 5 lượt trong 10 phút', async (t) => {
    const access = require('../src/services/access');
    const booking = await paidBooking(await Client.as('khach'));
    assert.equal(booking.payment_status, 'PAID');
    const active = access.activeCode('booking', booking.id);
    assert.equal(active.status, 'ACTIVE');
    const staff = await Client.as('letan');
    const frozen = Date.now();
    t.mock.method(Date, 'now', () => frozen);
    const opens = clock.fromDb(active.valid_from);
    const atMinute = minute => clock.setOffset(opens.plus(minute * clock.MIN) - frozen);
    const readBooking = () => db.q1('SELECT status, checkin_at FROM bookings WHERE id = ?', [booking.id]);
    const logs = () => db.q(
      "SELECT result, reason FROM checkin_logs WHERE booking_id = ? AND access_code_id = ? AND action = 'CHECKIN' ORDER BY id",
      [booking.id, active.id]
    );

    // Các mốc tính từ valid_from. Năm lượt đầu đều bị từ chối vì quét quá sớm.
    for (let minute = -5; minute < 0; minute++) {
      atMinute(minute);
      assert.throws(() => access.checkIn(active.code), /Chưa đến giờ/);
    }
    assert.equal(logs().length, 5);
    const locked = 'Mã bị tạm khóa do quét sai nhiều lần. Vui lòng liên hệ lễ tân.';
    atMinute(0);
    assert.equal(clock.nowDb(), active.valid_from);
    const response = await staff.post('/staff/checkin', { code: active.code });
    assert.equal(response.location, '/staff');
    assert.ok((await staff.get('/staff')).text.includes(locked));
    assert.equal(logs()[5].reason, locked);

    // Phút +5 loại lượt -5, nhưng lượt bị khóa ở phút 0 vẫn được tính.
    atMinute(5);
    assert.throws(() => access.checkIn(active.code), { message: locked });
    const denied = logs();
    assert.equal(denied.length, 7);
    assert.ok(denied.every(log => log.result === 'DENIED'));
    assert.equal(denied[6].reason, locked);
    assert.deepEqual({ ...readBooking() }, { status: 'CONFIRMED', checkin_at: null });

    // Phút +7 chỉ còn bốn lượt trong cửa sổ mở bên trái (-3, 7].
    atMinute(7);
    access.checkIn(active.code);
    assert.deepEqual({ ...readBooking() }, { status: 'IN_USE', checkin_at: clock.nowDb() });
    assert.equal(logs()[7].result, 'OK');
  });

  it('SA21 - Nhật ký ghi đúng lượt quét quá sớm và lượt check-in thành công tại quầy', async (t) => {
    const booking = await paidBooking(await Client.as('khach'));
    assert.equal(booking.payment_status, 'PAID');
    const active = require('../src/services/access').activeCode('booking', booking.id);
    const staff = await Client.as('letan');
    const staffId = db.val('SELECT id FROM users WHERE email = ?', ['letan@hubpass.local']);
    assert.ok(staffId);

    // Cố định đồng hồ trong mỗi yêu cầu để đối chiếu nhật ký chính xác đến giây.
    const frozen = Date.now();
    t.mock.method(Date, 'now', () => frozen);
    const early = clock.fromDb(active.valid_from).minus(1000);
    clock.setOffset(early - frozen);
    const denied = await staff.post('/staff/checkin', { code: active.code });
    assert.equal(denied.location, '/staff');
    clock.setOffset(clock.fromDb(booking.start_at) - frozen);
    const accepted = await staff.post('/staff/checkin', { code: active.code });
    assert.equal(accepted.location, '/staff/booking/' + booking.code);

    const logs = db.q(
      `SELECT booking_id, access_code_id, action, result, reason, at, staff_id, device_id
       FROM checkin_logs WHERE booking_id = ? ORDER BY id`, [booking.id]
    );
    assert.equal(logs.length, 2);
    for (const log of logs) {
      assert.equal(log.booking_id, booking.id);
      assert.equal(log.access_code_id, active.id);
      assert.equal(log.action, 'CHECKIN');
      assert.equal(log.staff_id, staffId);
      assert.equal(log.device_id, null);
    }
    assert.equal(logs[0].result, 'DENIED');
    assert.equal(logs[0].reason, `Chưa đến giờ. Check-in mở từ ${clock.fmtTime(active.valid_from)}.`);
    assert.equal(logs[0].at, clock.toDb(early));
    assert.equal(logs[1].result, 'OK');
    assert.equal(logs[1].at, booking.start_at);
    assert.equal(db.val('SELECT checkin_at FROM bookings WHERE id = ?', [booking.id]), logs[1].at);
  });

  it('SA22 - Mã cũ mở sớm 15 phút vẫn chịu giới hạn 10 phút tại quầy và cửa IoT', async (t) => {
    const owner = await Client.as('khach');
    const staff = await Client.as('letan');
    const door = new Client();
    const counterBooking = await paidBooking(owner, { start: '10:00' });
    const doorBooking = await paidBooking(owner, { start: '14:00' });
    assert.equal(require('../src/config').TESTING, true);
    const frozen = Date.now();
    t.mock.method(Date, 'now', () => frozen);

    for (const booking of [counterBooking, doorBooking]) {
      const startAt = clock.fromDb(booking.start_at);
      const opens = startAt.minus(10 * clock.MIN);
      const active = db.q1("SELECT * FROM access_codes WHERE booking_id=? AND status='ACTIVE'", [booking.id]);
      // Mô phỏng dữ liệu đã cấp trước bản sửa, không đổi cấu hình dùng chung với combo.
      const legacyFrom = clock.toDb(startAt.minus(15 * clock.MIN));
      db.x('UPDATE access_codes SET valid_from=? WHERE id=?', [legacyFrom, active.id]);
      assert.equal(require('../src/services/access').activeCode('booking', booking.id).valid_from, clock.toDb(opens));
      const device = db.q1('SELECT * FROM iot_devices WHERE room_id=?', [booking.room_id]);
      const scan = async () => {
        const response = await door.req('POST', '/api/iot/open', {
          body: JSON.stringify({ device_key: device.device_key, code: active.code }),
          headers: { 'content-type': 'application/json' }
        });
        assert.equal(response.status, 200);
        return response.json();
      };
      const atCounter = () => staff.post('/staff/checkin', { code: active.code });
      const readBooking = () => db.q1('SELECT status, checkin_at FROM bookings WHERE id=?', [booking.id]);
      const events = () => db.q('SELECT action, result, reason, device_id FROM checkin_logs WHERE booking_id=? ORDER BY id', [booking.id]);

      clock.setOffset(opens.minus(1000) - frozen);
      if (booking === counterBooking) assert.equal((await atCounter()).location, '/staff');
      else assert.equal((await scan()).ok, false);
      assert.match(events()[0].reason, /Chưa đến giờ/);
      assert.deepEqual({ ...readBooking() }, { status: 'CONFIRMED', checkin_at: null });

      clock.setOffset(opens - frozen);
      if (booking === counterBooking) assert.equal((await atCounter()).location, '/staff/booking/' + booking.code);
      else assert.equal((await scan()).ok, true);
      const initial = readBooking();
      assert.equal(initial.status, 'IN_USE');
      assert.equal(initial.checkin_at, clock.toDb(opens));

      clock.setOffset(opens.plus(clock.MIN) - frozen);
      assert.equal((await scan()).ok, true);
      assert.deepEqual(readBooking(), initial);
      const logs = events();
      assert.deepEqual(logs.filter(l => l.action === 'CHECKIN').map(l => l.result), ['DENIED', 'OK']);
      const opened = logs.filter(l => l.action === 'DOOR_OPEN');
      assert.equal(opened.length, booking === counterBooking ? 1 : 2);
      assert.ok(opened.every(l => l.result === 'OK' && l.device_id === device.id));
      assert.equal(db.val('SELECT valid_from FROM access_codes WHERE id=?', [active.id]), legacyFrom);
    }
  });
});

describe('F17 - Check-out', () => {
  const access = require('../src/services/access');

  async function readyForCheckout(t) {
    const booking = await paidBooking(await Client.as('khach'));
    assert.equal(booking.payment_status, 'PAID');
    const active = access.activeCode('booking', booking.id);
    const frozen = Date.now();
    t.mock.method(Date, 'now', () => frozen);
    clock.setOffset(clock.fromDb(booking.start_at) - frozen);
    access.checkIn(active.code);
    assert.equal(db.val('SELECT status FROM bookings WHERE id=?', [booking.id]), 'IN_USE');
    clock.setOffset(clock.fromDb(booking.end_at) - frozen);
    return { booking, active };
  }

  it('SA23 - Check-out đúng giờ hoàn tất booking và ghi nhật ký thành công', async (t) => {
    const { booking } = await readyForCheckout(t);
    access.checkOut(booking.id);
    const updated = db.q1('SELECT status, checkout_at FROM bookings WHERE id=?', [booking.id]);
    assert.equal(updated.status, 'COMPLETED');
    assert.equal(updated.checkout_at, booking.end_at);
    const logs = db.q("SELECT result, at FROM checkin_logs WHERE booking_id=? AND action='CHECKOUT'", [booking.id]);
    assert.equal(logs.length, 1);
    assert.equal(logs[0].result, 'OK');
    assert.equal(logs[0].at, booking.end_at);
  });

  it('SA24 - Thu hồi mã khi check-out và từ chối sử dụng lại', async (t) => {
    const { booking, active } = await readyForCheckout(t);
    access.checkOut(booking.id);
    const revoked = db.q1('SELECT status, revoked_at, revoke_reason FROM access_codes WHERE id=?', [active.id]);
    assert.equal(revoked.status, 'REVOKED');
    assert.equal(revoked.revoked_at, booking.end_at);
    assert.equal(revoked.revoke_reason, 'Đã check-out');
    assert.equal(db.val("SELECT COUNT(*) FROM access_codes WHERE booking_id=? AND status='ACTIVE'", [booking.id]), 0);
    assert.throws(() => access.checkIn(active.code), /Mã đã bị thu hồi/);
    assert.equal(db.val('SELECT status FROM bookings WHERE id=?', [booking.id]), 'COMPLETED');
  });

  it('SA25 - Từ chối check-out lần hai, giữ giờ trả phòng và không nhân đôi giao dịch', async (t) => {
    const { booking } = await readyForCheckout(t);
    const snapshot = () => ({
      booking: db.q1('SELECT status, checkout_at, surcharge_amount, points_awarded FROM bookings WHERE id=?', [booking.id]),
      customer: db.q1('SELECT points, total_spent FROM users WHERE id=?', [booking.user_id]),
      rewards: db.q("SELECT id, points FROM loyalty_transactions WHERE user_id=? AND kind='EARN' AND ref=?",
        [booking.user_id, 'booking:' + booking.code]),
      fees: db.q("SELECT id FROM payments WHERE ref_type='booking' AND ref_id=? AND purpose='SURCHARGE'", [booking.id]),
      logs: db.q("SELECT id FROM checkin_logs WHERE booking_id=? AND action='CHECKOUT' AND result='OK'", [booking.id])
    });
    access.checkOut(booking.id);
    const first = snapshot();
    assert.equal(first.booking.status, 'COMPLETED');
    assert.equal(first.booking.checkout_at, booking.end_at);
    assert.equal(first.rewards.length, 1);
    assert.equal(first.fees.length, 0);
    assert.equal(first.logs.length, 1);

    // Lần thử muộn không được tạo khoản thu mới cho đơn đã hoàn tất.
    clock.setOffset(clock.fromDb(booking.end_at).plus(clock.HOUR) - Date.now());
    assert.throws(() => access.checkOut(booking.id), /Chỉ check-out được đơn đang sử dụng/);
    assert.deepEqual(snapshot(), first);
  });

  function assertNoSurcharge(id) {
    assert.equal(db.val('SELECT surcharge_amount FROM bookings WHERE id=?', [id]), 0);
    assert.equal(db.val("SELECT COUNT(*) FROM payments WHERE ref_type='booking' AND ref_id=? AND purpose='SURCHARGE'", [id]), 0);
  }

  it('SA26 - Không thể check-out đơn đã thanh toán nhưng chưa check-in', async () => {
    const booking = await paidBooking(await Client.as('khach'));
    assert.equal(booking.status, 'CONFIRMED');
    assert.equal(booking.payment_status, 'PAID');
    const active = access.activeCode('booking', booking.id);
    assert.equal(active.status, 'ACTIVE');
    const points = () => db.val('SELECT points FROM users WHERE id=?', [booking.user_id]);
    const before = points();
    goTo(clock.fromDb(booking.start_at));
    assert.throws(() => access.checkOut(booking.id), /Chỉ check-out được đơn đang sử dụng/);
    const updated = db.q1('SELECT status, checkout_at, points_awarded FROM bookings WHERE id=?', [booking.id]);
    assert.equal(updated.status, 'CONFIRMED');
    assert.equal(updated.checkout_at, null);
    assert.deepEqual(access.activeCode('booking', booking.id), active);
    assert.equal(updated.points_awarded, 0);
    assert.equal(points(), before);
    assertNoSurcharge(booking.id);
  });

  it('SA27 - Hai phiên lễ tân gửi check-out gần đồng thời chỉ thành công một lần', async (t) => {
    const { booking } = await readyForCheckout(t);
    const points = () => db.val('SELECT points FROM users WHERE id=?', [booking.user_id]);
    const before = points();
    const path = '/staff/booking/' + booking.code;
    const clients = [await Client.as('letan'), await Client.as('letan')];
    // Chuẩn bị CSRF trước để gửi hai POST liền nhau, mỗi phiên nhận thông báo riêng.
    const tokens = await Promise.all(clients.map(client => client.csrf()));
    const responses = await Promise.all(clients.map((client, i) =>
      client.req('POST', path + '/checkout', { body: new URLSearchParams({ csrf_token: tokens[i] }) })
    ));
    for (const response of responses) {
      assert.equal(response.status, 302);
      assert.equal(response.location, path);
    }
    const pages = await Promise.all(clients.map(client => client.get(path)));
    for (const page of pages) assert.equal(page.status, 200);
    assert.equal(pages.filter(page => page.text.includes('Check-out thành công.')).length, 1);
    assert.equal(pages.filter(page => page.text.includes('Chỉ check-out được đơn đang sử dụng.')).length, 1);

    const updated = db.q1('SELECT status, checkout_at FROM bookings WHERE id=?', [booking.id]);
    assert.equal(updated.status, 'COMPLETED');
    assert.equal(updated.checkout_at, booking.end_at);
    const rewards = db.q("SELECT points FROM loyalty_transactions WHERE user_id=? AND kind='EARN' AND ref=?",
      [booking.user_id, 'booking:' + booking.code]);
    assert.equal(rewards.length, 1);
    assert.equal(points() - before, rewards[0].points);
    assertNoSurcharge(booking.id);
    assert.equal(db.val("SELECT COUNT(*) FROM checkin_logs WHERE booking_id=? AND action='CHECKOUT' AND result='OK'", [booking.id]), 1);
  });

  it('SA28 - Check-out đúng giờ và muộn đúng 10 phút đều không có phụ phí', async (t) => {
    const owner = await Client.as('khach');
    const onTime = await paidBooking(owner, { start: '10:00' });
    const grace = await paidBooking(owner, { start: '14:00' });
    const frozen = Date.now();
    t.mock.method(Date, 'now', () => frozen);
    for (const [booking, minutes] of [[onTime, 0], [grace, 10]]) {
      clock.setOffset(clock.fromDb(booking.start_at) - frozen);
      access.checkIn(access.activeCode('booking', booking.id).code);
      const target = clock.fromDb(booking.end_at).plus(minutes * clock.MIN);
      clock.setOffset(target - frozen);
      assert.equal(clock.nowDb(), clock.toDb(target));
      const result = access.checkOut(booking.id);
      assert.equal(result.fee, 0);
      assert.equal(result.surcharge_payment, null);
      const updated = db.q1('SELECT status, checkout_at FROM bookings WHERE id=?', [booking.id]);
      assert.equal(updated.status, 'COMPLETED');
      assert.equal(updated.checkout_at, clock.toDb(target));
      assertNoSurcharge(booking.id);
    }
  });
});

describe('F18 - Theo dõi thời gian sử dụng và nhật ký ra vào', () => {
  async function completedVisit(t) {
    const owner = await Client.as('khach');
    const booking = await paidBooking(owner);
    const staff = await Client.as('letan');
    const active = require('../src/services/access').activeCode('booking', booking.id);
    const frozen = Date.now();
    t.mock.method(Date, 'now', () => frozen);
    // Giờ thực tế khác giờ đặt để phát hiện việc hiển thị nhầm lịch đặt phòng.
    const denied = clock.fromDb(active.valid_from).minus(1000);
    const entered = clock.fromDb(booking.start_at).plus(3 * clock.MIN + 17000);
    const left = clock.fromDb(booking.end_at).minus(7 * clock.MIN + 23000);
    const staffPath = '/staff/booking/' + booking.code;
    clock.setOffset(denied - frozen);
    assert.equal((await staff.post('/staff/checkin', { code: active.code })).location, '/staff');
    clock.setOffset(entered - frozen);
    assert.equal((await staff.post('/staff/checkin', { code: active.code })).location, staffPath);
    clock.setOffset(left - frozen);
    assert.equal((await staff.post(staffPath + '/checkout')).status, 302);
    assert.equal(db.val('SELECT status FROM bookings WHERE id=?', [booking.id]), 'COMPLETED');
    return {
      owner, staff, booking, staffPath, customerPath: '/me/bookings/' + booking.code,
      denied: clock.toDb(denied), entered: clock.toDb(entered), left: clock.toDb(left)
    };
  }

  it('SA29 - Giờ sử dụng thực tế khớp cả booking và nhật ký đến từng giây', async (t) => {
    const { booking, entered, left } = await completedVisit(t);
    const row = db.q1('SELECT checkin_at, checkout_at FROM bookings WHERE id=?', [booking.id]);
    assert.equal(row.checkin_at, entered);
    assert.equal(row.checkout_at, left);
    assert.ok(clock.fromDb(row.checkout_at) > clock.fromDb(row.checkin_at));
    const logs = db.q("SELECT action, at FROM checkin_logs WHERE booking_id=? AND result='OK' ORDER BY id", [booking.id]);
    assert.deepEqual(logs.map(l => [l.action, l.at]), [['CHECKIN', row.checkin_at], ['CHECKOUT', row.checkout_at]]);
  });

  it('SA30 - Ghi đúng thứ tự, kết quả và nhân viên cho toàn bộ lượt sử dụng', async (t) => {
    const { booking, denied, entered, left } = await completedVisit(t);
    const staffId = db.val('SELECT id FROM users WHERE email=?', ['letan@hubpass.local']);
    assert.ok(staffId);
    const logs = db.q('SELECT action, result, at, staff_id FROM checkin_logs WHERE booking_id=? ORDER BY id', [booking.id]);
    assert.deepEqual(logs.map(l => [l.action, l.result, l.at, l.staff_id]), [
      ['CHECKIN', 'DENIED', denied, staffId],
      ['CHECKIN', 'OK', entered, staffId],
      ['CHECKOUT', 'OK', left, staffId]
    ]);
  });

  function assertHistory(page, visit, atDesk = false) {
    assert.equal(page.status, 200);
    const heading = atDesk ? 'Nhật ký ra vào' : 'Lịch sử ra vào';
    const list = page.text.match(new RegExp('<h3>' + heading + '</h3>\\s*<ul class="timeline">([\\s\\S]*?)</ul>'));
    assert.ok(list, 'Thiếu bảng lịch sử ' + heading);
    // Chỉ lấy dòng đầu mỗi sự kiện, bỏ phần giải thích bên dưới hoặc sau dấu gạch.
    const rows = [...list[1].matchAll(/<li>([^<]*)/g)].map(m => m[1].split(' – ')[0].trim());
    const ok = atDesk ? 'OK' : 'Thành công';
    const denied = atDesk ? 'TỪ CHỐI' : 'Từ chối';
    assert.deepEqual(rows, [
      clock.fmtDt(visit.left) + ' · CHECKOUT · ' + ok,
      clock.fmtDt(visit.entered) + ' · CHECKIN · ' + ok,
      clock.fmtDt(visit.denied) + ' · CHECKIN · ' + denied
    ]);
  }

  it('SA31 - Chủ đơn thấy đúng giờ và kết quả từng lượt trên trang đã hoàn tất', async (t) => {
    const visit = await completedVisit(t);
    assertHistory(await visit.owner.get(visit.customerPath), visit);
  });

  it('SA32 - Khách khác không xem được lịch sử ra vào của chủ đơn', async (t) => {
    const visit = await completedVisit(t);
    const other = await Client.as('khach2');
    assert.equal((await other.get('/me')).status, 200);
    assertHistory(await visit.owner.get(visit.customerPath), visit);
    const denied = await other.get(visit.customerPath);
    assert.equal(denied.status, 404);
    for (const value of [visit.booking.code, visit.booking.customer_name, 'Lịch sử ra vào',
      clock.fmtDt(visit.denied), clock.fmtDt(visit.entered), clock.fmtDt(visit.left)]) {
      assert.ok(!denied.text.includes(value), 'Phản hồi 404 không được lộ dữ liệu lượt sử dụng');
    }
  });

  it('SA33 - Lễ tân và Admin xem được giờ vào, ra tại quầy, khách và F&B bị từ chối', async (t) => {
    const visit = await completedVisit(t);
    for (const client of [visit.staff, await Client.as('admin')]) {
      const page = await client.get(visit.staffPath);
      assertHistory(page, visit, true);
      assert.ok(page.text.includes('<dt>Check-in</dt><dd>' + clock.fmtDt(visit.entered) + '</dd>'));
      assert.ok(page.text.includes('<dt>Check-out</dt><dd>' + clock.fmtDt(visit.left) + '</dd>'));
    }
    for (const client of [visit.owner, await Client.as('fnb')]) {
      const page = await client.get(visit.staffPath);
      assert.equal(page.status, 403);
      assert.ok(!page.text.includes('Nhật ký ra vào'));
    }
  });

  it('SA34 - Hai trang tính thời lượng từ giờ thực tế, bỏ phần giây lẻ', async (t) => {
    const visit = await completedVisit(t);
    // Lịch đặt 2 giờ, thực tế từ 10:03:17 đến 11:52:37.
    for (const page of [await visit.owner.get(visit.customerPath), await visit.staff.get(visit.staffPath)]) {
      assert.equal(page.status, 200);
      assert.ok(page.text.includes('<strong>1 giờ 49 phút</strong>'));
      assert.ok(!page.text.includes('Tính đến lúc tải trang'));
      for (const kind of ['CHECKIN', 'CHECKOUT', 'denied']) assert.ok(page.text.includes('access-event-' + kind));
    }
  });

  it('SA35 - Đang sử dụng tính đến lúc tải trang theo đồng hồ HubPass', async (t) => {
    const owner = await Client.as('khach');
    const booking = await paidBooking(owner);
    const access = require('../src/services/access');
    const frozen = Date.now();
    t.mock.method(Date, 'now', () => frozen);
    const start = clock.fromDb(booking.start_at).plus(4 * clock.MIN);
    clock.setOffset(start - frozen);
    access.checkIn(access.activeCode('booking', booking.id).code);
    for (const minutes of [5, 65]) {
      clock.setOffset(start.plus(minutes * clock.MIN) - frozen);
      const page = await owner.get('/me/bookings/' + booking.code);
      assert.equal(page.status, 200);
      assert.ok(page.text.includes(minutes === 5 ? '0 giờ 05 phút' : '1 giờ 05 phút'));
      assert.ok(page.text.includes('Tính đến lúc tải trang'));
    }
  });

  it('SA36 - Chưa check-in không hiển thị thời lượng giả', async () => {
    const owner = await Client.as('khach');
    const booking = await paidBooking(owner);
    const staff = await Client.as('letan');
    for (const page of [await owner.get('/me/bookings/' + booking.code), await staff.get('/staff/booking/' + booking.code)]) {
      assert.equal(page.status, 200);
      assert.ok(!page.text.includes('access-summary'));
    }
  });

  it('SA37 - Thiếu, sai ngày hoặc đảo thứ tự mốc giờ không tạo thời lượng sai', () => {
    const { env } = require('../src/templates');
    const start = '2026-12-28 03:00:00';
    for (const [checkin_at, checkout_at] of [[null, start], [start, null], ['sai', start],
      [start, '2026-12-32 04:00:00'], [start, '2026-12-28 02:59:59']]) {
      const html = env.renderString('{% from "booking_history.html" import booking_history %}{{ booking_history(b, [], true) }}',
        { b: { status: 'COMPLETED', checkin_at, checkout_at } });
      assert.ok(html.includes('Chưa đủ dữ liệu'));
      assert.ok(!html.includes('NaN'));
    }
  });
});

describe('F40 - Màn hình lễ tân', () => {
  const detail = b => '/staff/booking/' + b.code;
  const read = b => db.q1('SELECT * FROM bookings WHERE id=?', [b.id]);
  const codes = b => db.q('SELECT * FROM access_codes WHERE booking_id=? ORDER BY id', [b.id]);
  const active = b => codes(b).filter(row => row.status === 'ACTIVE');

  async function reception(t, role = 'letan') {
    const owner = await Client.as('khach');
    const b = await paidBooking(owner);
    const staff = await Client.as(role);
    assert.equal(b.status, 'CONFIRMED');
    assert.equal(b.payment_status, 'PAID');
    assert.equal(active(b).length, 1);
    const frozen = Date.now();
    t.mock.method(Date, 'now', () => frozen);
    const start = clock.fromDb(b.start_at);
    const at = offset => clock.setOffset(start.plus(offset) - frozen);
    at(0);
    return { b, staff, owner, at, code: active(b)[0].code };
  }

  async function action(staff, b, name, data = {}) {
    const response = await staff.post(detail(b) + '/' + name, data);
    assert.equal(response.status, 302);
    assert.equal(response.location, detail(b));
    const page = await staff.get(response.location);
    assert.equal(page.status, 200);
    return page.text;
  }

  it('SA38 - Dashboard lễ tân có form nhập mã và thao tác cho khách sắp đến', async (t) => {
    const { b, staff, at } = await reception(t);
    at(-30 * clock.MIN);
    const page = await staff.get('/staff');
    assert.equal(page.status, 200);
    assert.ok(page.text.includes('Quầy lễ tân'));
    assert.ok(page.text.includes('action="/staff/checkin"'));
    assert.ok(page.text.includes('href="' + detail(b) + '"'));
    assert.ok(page.text.includes('action="' + detail(b) + '/checkin"'));
    assert.ok(!page.text.includes('action="' + detail(b) + '/checkout"'));
  });

  it('SA39 - Admin tra cứu đơn và thực hiện check-in tại quầy với đúng tài khoản', async (t) => {
    const { b, staff, at } = await reception(t, 'admin');
    at(-4 * clock.HOUR);
    const page = await staff.get('/staff', { q: b.code });
    assert.equal(page.status, 200);
    assert.ok(page.text.includes('Quầy lễ tân'));
    assert.ok(page.text.includes('action="/staff/checkin"'));
    assert.ok(page.text.includes('href="' + detail(b) + '"'));
    at(0);
    assert.ok((await action(staff, b, 'checkin')).includes('Check-in thành công.'));
    const adminId = db.val("SELECT id FROM users WHERE role='ADMIN' AND email='admin@hubpass.local'");
    assert.ok(adminId);
    assert.equal(db.val("SELECT staff_id FROM checkin_logs WHERE booking_id=? AND action='CHECKIN' AND result='OK'", [b.id]), adminId);
  });

  it('SA40 - Khách và F&B bị từ chối khi gửi trực tiếp các thao tác lễ tân', async (t) => {
    const { b, owner, code, at } = await reception(t);
    const original = codes(b);
    for (const client of [owner, await Client.as('fnb')]) {
      at(0);
      assert.equal((await client.post('/staff/checkin', { code })).status, 403);
      for (const name of ['checkin', 'checkout', 'reissue', 'noshow']) {
        if (name === 'noshow') at(15 * clock.MIN);
        assert.equal((await client.post(detail(b) + '/' + name)).status, 403, name);
      }
    }
    assert.deepEqual(read(b), b);
    assert.deepEqual(codes(b), original);
    assert.equal(db.val('SELECT COUNT(*) FROM checkin_logs WHERE booking_id=?', [b.id]), 0);
  });

  it('SA41 - Check-in bằng nút theo đơn chuyển dashboard sang thao tác check-out', async (t) => {
    const { b, staff } = await reception(t);
    const html = await action(staff, b, 'checkin');
    assert.ok(html.includes('Check-in thành công.'));
    assert.equal(read(b).status, 'IN_USE');
    assert.equal(read(b).checkin_at, b.start_at);
    const page = await staff.get('/staff');
    assert.ok(page.text.includes('action="' + detail(b) + '/checkout"'));
    assert.ok(!page.text.includes('action="' + detail(b) + '/checkin"'));
  });

  it('SA42 - Check-out tại quầy thông báo thành công và bỏ đơn khỏi danh sách đang dùng', async (t) => {
    const { b, staff, at } = await reception(t);
    await action(staff, b, 'checkin');
    assert.equal(read(b).status, 'IN_USE');
    const original = active(b)[0];
    at(clock.fromDb(b.end_at) - clock.fromDb(b.start_at));
    const html = await action(staff, b, 'checkout');
    assert.ok(html.includes('Check-out thành công.'));
    assert.equal(read(b).status, 'COMPLETED');
    assert.equal(read(b).checkout_at, b.end_at);
    const revoked = codes(b).find(row => row.id === original.id);
    assert.equal(revoked.status, 'REVOKED');
    assert.equal(revoked.revoked_at, b.end_at);
    assert.equal(active(b).length, 0);
    const page = await staff.get('/staff');
    assert.equal(page.status, 200);
    assert.ok(!page.text.includes(detail(b)));
  });

  it('SA43 - Trước hạn no-show một giây, ẩn nút và từ chối cả POST trực tiếp', async (t) => {
    const { b, staff, at } = await reception(t);
    at(15 * clock.MIN - 1000);
    const before = codes(b);
    const page = await staff.get(detail(b));
    assert.equal(page.status, 200);
    assert.ok(!page.text.includes('action="' + detail(b) + '/noshow"'));
    assert.match(await action(staff, b, 'noshow'), /Chỉ đánh dấu vắng mặt sau 15 phút/);
    assert.equal(read(b).status, 'CONFIRMED');
    assert.deepEqual(codes(b), before);
  });

  it('SA44 - Hết 15 phút ân hạn, lễ tân đánh dấu vắng mặt, thu hồi mã và không hoàn tiền', async (t) => {
    const { b, staff, owner, at } = await reception(t);
    const { autoNoShow } = require('../src/services/jobs');
    const actors = row => db.q(
      "SELECT actor_role FROM audit_logs WHERE action='booking.no_show' AND entity='booking' AND entity_id=? ORDER BY id",
      [String(row.id)]
    ).map(log => log.actor_role);
    at(15 * clock.MIN);
    autoNoShow();
    assert.equal(read(b).status, 'CONFIRMED');
    assert.equal(active(b).length, 1);
    const page = await staff.get(detail(b));
    assert.ok(page.text.includes('action="' + detail(b) + '/noshow"'));
    const html = await action(staff, b, 'noshow');
    assert.ok(html.includes('Đã đánh dấu vắng mặt.'));
    assert.ok(!html.includes('action="' + detail(b) + '/noshow"'));
    assert.equal(read(b).status, 'NO_SHOW');
    assert.equal(read(b).checkin_at, null);
    assert.equal(active(b).length, 0);
    assert.equal(codes(b)[0].status, 'REVOKED');
    assert.equal(db.val("SELECT COUNT(*) FROM refunds WHERE ref_type='booking' AND ref_id=?", [b.id]), 0);
    assert.deepEqual(actors(b), ['RECEPTION']);

    // Đơn thứ hai không có thao tác tại quầy. Tác vụ tự động chỉ xử lý từ end_at.
    const unattended = await paidBooking(owner);
    const endOffset = clock.fromDb(unattended.end_at) - clock.fromDb(b.start_at);
    at(endOffset - 1000);
    autoNoShow();
    assert.equal(read(unattended).status, 'CONFIRMED');
    at(endOffset);
    autoNoShow();
    assert.equal(read(unattended).status, 'NO_SHOW');
    assert.equal(codes(unattended)[0].status, 'REVOKED');
    assert.deepEqual(actors(unattended), ['SYSTEM']);
    assert.deepEqual(actors(b), ['RECEPTION']);
  });

  const verification = b => ({
    verify_name: b.customer_name, verify_phone: b.customer_phone, reason: 'Khách mất mã'
  });

  it('SA45 - Cấp lại mã từ chi tiết đơn, hiển thị mã mới và ghi lý do vào audit', async (t) => {
    const { b, staff, code } = await reception(t);
    const page = await staff.get(detail(b));
    assert.ok(page.text.includes('action="' + detail(b) + '/reissue"'));
    const reason = 'Khách mất vé tại quầy';
    const html = await action(staff, b, 'reissue', { ...verification(b), reason });
    const issued = active(b);
    assert.equal(issued.length, 1);
    assert.notEqual(issued[0].code, code);
    assert.ok(html.includes('Đã cấp mã mới: ' + issued[0].code));
    assert.equal(read(b).status, 'CONFIRMED');
    const audit = db.q("SELECT actor_role, reason FROM audit_logs WHERE entity='booking' AND entity_id=? AND action='access.reissue'", [String(b.id)]);
    assert.equal(audit.length, 1);
    assert.equal(audit[0].actor_role, 'RECEPTION');
    assert.equal(audit[0].reason, reason);
  });

  it('SA46 - Sau cấp lại, cùng một đơn chỉ nhận mã mới tại quầy', async (t) => {
    const { b, staff, code, at } = await reception(t);
    at(-10 * clock.MIN - 1000);
    await action(staff, b, 'reissue', verification(b));
    const old = codes(b).find(row => row.code === code);
    assert.equal(old.status, 'REVOKED');
    assert.equal(old.revoked_at, clock.nowDb());
    const replacement = active(b)[0];
    assert.notEqual(replacement.code, code);
    const early = await staff.post('/staff/checkin', { code: replacement.code });
    assert.equal(early.location, '/staff');
    assert.match((await staff.get('/staff')).text, /Chưa đến giờ/);
    assert.equal(read(b).status, 'CONFIRMED');
    at(-10 * clock.MIN);
    const denied = await staff.post('/staff/checkin', { code });
    assert.equal(denied.location, '/staff');
    assert.match((await staff.get('/staff')).text, /Mã đã bị thu hồi/);
    assert.equal(read(b).status, 'CONFIRMED');
    const accepted = await staff.post('/staff/checkin', { code: replacement.code });
    assert.equal(accepted.location, detail(b));
    assert.equal(read(b).status, 'IN_USE');
    assert.equal(read(b).checkin_at, clock.nowDb());
  });

  it('SA47 - Không cấp lại mã cho đơn chưa thanh toán hoặc đã hoàn tất', async (t) => {
    const { b, staff, owner, at } = await reception(t);
    await action(staff, b, 'checkin');
    at(clock.MIN);
    await action(staff, b, 'checkout');
    assert.equal(read(b).status, 'COMPLETED');
    const hold = await owner.post('/book', form());
    assert.match(hold.location, /^\/pay\//);
    const pending = db.q1("SELECT b.* FROM bookings b JOIN payments p ON p.ref_id=b.id WHERE p.ref_type='booking' AND p.code=?",
      [hold.location.split('/').at(-1)]);
    assert.equal(pending.status, 'PENDING_PAYMENT');
    assert.equal(pending.payment_status, 'UNPAID');
    for (const row of [pending, b]) {
      const before = codes(row);
      const html = await action(staff, row, 'reissue', verification(row));
      assert.match(html, /Chỉ cấp lại mã cho đơn đã thanh toán và còn hiệu lực/);
      assert.ok(!html.includes('action="' + detail(row) + '/reissue"'));
      assert.deepEqual(codes(row), before);
      assert.equal(active(row).length, 0);
    }
  });

  it('SA48 - Form xác minh để trống và từ chối khi thiếu một trong hai trường', async (t) => {
    const { b, staff } = await reception(t);
    const page = await staff.get(detail(b));
    const before = codes(b);
    for (const field of ['verify_name', 'verify_phone']) {
      const input = page.text.match(new RegExp('<input[^>]*name="' + field + '"[^>]*>'))[0];
      assert.match(input, /\brequired\b/);
      assert.doesNotMatch(input, /\bvalue=/);
      const html = await action(staff, b, 'reissue', { ...verification(b), [field]: '   ' });
      assert.match(html, /Vui lòng nhập đủ họ tên và số điện thoại/);
      assert.deepEqual(codes(b), before);
    }

    // Hồ sơ cũ có thể chưa có số điện thoại (form hồ sơ hiện bắt buộc nhập); không dùng số cũ lưu trên đơn online để thay thế.
    db.x('UPDATE users SET phone=NULL WHERE id=?', [b.user_id]);
    assert.equal(db.val('SELECT phone FROM users WHERE id=?', [b.user_id]), null);
    assert.match(await action(staff, b, 'reissue', verification(b)), /Không thể xác minh/);
    assert.deepEqual(codes(b), before);
  });

  it('SA49 - Đúng số điện thoại nhưng sai tên không được cấp lại mã', async (t) => {
    const { b, staff } = await reception(t);
    const before = codes(b);
    const html = await action(staff, b, 'reissue', { ...verification(b), verify_name: 'Tên khách khác' });
    assert.match(html, /Không thể xác minh thông tin khách hàng/);
    assert.deepEqual(codes(b), before);
  });

  it('SA50 - Đúng tên nhưng sai số điện thoại không được cấp lại mã', async (t) => {
    const { b, staff } = await reception(t);
    const before = codes(b);
    const html = await action(staff, b, 'reissue', { ...verification(b), verify_phone: '0900000099' });
    assert.match(html, /Không thể xác minh thông tin khách hàng/);
    assert.deepEqual(codes(b), before);
  });

  it('SA51 - Xác minh hồ sơ online hoặc thông tin tại quầy, giữ hiệu lực và bảo mật audit', async (t) => {
    const { b, staff, owner } = await reception(t);
    // Phân biệt hồ sơ hiện tại với thông tin đã lưu lúc đặt.
    const profile = { full_name: 'Lê Minh Anh', phone: '0912345679' };
    await owner.post('/me/profile', profile);
    assert.match(await action(staff, b, 'reissue', verification(b)), /Không thể xác minh/);
    const normalized = { verify_name: '  LÊ   minh  anh ', verify_phone: '+84 912-345.679', reason: 'Khách mất mã' };
    const before = active(b)[0];
    await action(staff, b, 'reissue', normalized);
    assert.equal(active(b).length, 1);
    const after = active(b)[0];
    assert.notEqual(after.code, before.code);
    assert.equal(after.valid_from, before.valid_from);
    assert.equal(after.valid_until, before.valid_until);
    assert.equal(codes(b).find(row => row.id === before.id).status, 'REVOKED');
    const audit = db.q("SELECT * FROM audit_logs WHERE action='access.reissue' AND entity='booking' AND entity_id=?", [String(b.id)]);
    assert.equal(audit.length, 1);
    for (const value of [before.code, after.code, profile.full_name, profile.phone, normalized.verify_name, normalized.verify_phone]) {
      assert.ok(!JSON.stringify(audit).includes(value));
    }

    await staff.post('/staff/shift', { do: 'open', opening_cash: '100000' });
    const walk = await staff.post('/staff/walkin', form({ name: 'Vũ Thu Hà', phone: '0987654321', method: 'cash' }));
    assert.match(walk.location, /^\/staff\/booking\//);
    const guest = db.q1('SELECT * FROM bookings WHERE code=?', [walk.location.split('/').at(-1)]);
    assert.equal(guest.channel, 'WALK_IN');
    assert.equal(guest.user_id, null);
    const original = active(guest)[0];
    assert.match(await action(staff, guest, 'reissue', normalized), /Không thể xác minh/);
    assert.match(await action(staff, guest, 'reissue', verification(guest)), /Đã cấp mã mới/);
    assert.equal(active(guest).length, 1);
    assert.notEqual(active(guest)[0].code, original.code);
  });

  it('SA52 - Mã cũ vẫn dùng được sau xác minh sai hoặc lỗi ghi nhật ký khi cấp lại', async (t) => {
    const { b, staff, code } = await reception(t);
    const before = codes(b);
    assert.match(await action(staff, b, 'reissue', { ...verification(b), verify_name: 'Khách khác' }), /Không thể xác minh/);
    assert.deepEqual(codes(b), before);
    // Lỗi sau khi sinh mã phải hoàn tác cả thu hồi và cấp mới.
    const audit = require('../src/services/audit');
    const failure = t.mock.method(audit, 'log', () => { throw new Error('Lỗi audit mô phỏng'); });
    const actor = db.q1("SELECT * FROM users WHERE email='letan@hubpass.local'");
    assert.throws(() => require('../src/services/access').reissue('booking', b.id, actor, 'Khách mất mã',
      { name: b.customer_name, phone: b.customer_phone }), /Lỗi audit mô phỏng/);
    failure.mock.restore();
    assert.deepEqual(codes(b), before);
    assert.equal(db.val("SELECT COUNT(*) FROM checkin_logs WHERE booking_id=? AND action='REISSUE'", [b.id]), 0);
    assert.equal((await staff.post('/staff/checkin', { code })).location, detail(b));
    assert.equal(read(b).status, 'IN_USE');
  });

  it('SA53 - POST trực tiếp có CSRF nhưng thiếu xác minh không thể cấp lại mã', async (t) => {
    const { b, staff } = await reception(t, 'admin');
    const before = codes(b);
    const html = await action(staff, b, 'reissue', { reason: 'Khách mất mã' });
    assert.match(html, /Vui lòng nhập đủ họ tên và số điện thoại/);
    // Không cho phép chèn dữ liệu xác minh vào nhật ký qua trường lý do.
    const unsafe = await action(staff, b, 'reissue', { ...verification(b), reason: b.customer_phone });
    assert.match(unsafe, /Vui lòng chọn lý do cấp lại mã/);
    assert.deepEqual(codes(b), before);
    assert.equal(db.val("SELECT COUNT(*) FROM audit_logs WHERE action='access.reissue' AND entity_id=?", [String(b.id)]), 0);
  });
});
