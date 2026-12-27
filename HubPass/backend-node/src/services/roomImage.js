'use strict';
/** Lưu ảnh phòng. Trình duyệt đã thu nhỏ/nén thành JPEG; server kiểm tra lại rồi mới ghi file. */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const config = require('../config');
const db = require('../db');
const { BusinessError } = require('./common');

const PREFIX = 'data:image/jpeg;base64,';
const MAX_BYTES = 400 * 1024;

/** value: giá trị ô ẩn gửi lên; current: đường dẫn ảnh đang lưu. Trả về đường dẫn để ghi vào CSDL. */
exports.save = (value, current = null) => {
  // Không chọn ảnh mới: giữ ảnh cũ (không tin đường dẫn do trình duyệt gửi lên)
  if (!value || !value.startsWith('data:')) return current;
  if (!value.startsWith(PREFIX)) throw new BusinessError('Ảnh không đúng định dạng.');
  const buf = Buffer.from(value.slice(PREFIX.length), 'base64');
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8 || buf[2] !== 0xff) throw new BusinessError('Tệp tải lên không phải ảnh JPEG.');
  if (buf.length > MAX_BYTES) throw new BusinessError('Ảnh quá lớn (tối đa 400 KB sau khi nén).');
  const dir = path.join(config.APP, 'static', 'uploads', 'rooms');
  fs.mkdirSync(dir, { recursive: true });
  const name = `${crypto.randomBytes(12).toString('hex')}.jpg`;
  fs.writeFileSync(path.join(dir, name), buf);
  return `/static/uploads/rooms/${name}`;
};

const MAX_PER_ROOM = 6;

/** Danh sách ảnh của một phòng, ảnh bìa đứng đầu. */
exports.list = (roomId) => db.q('SELECT i.id, i.path, (i.path=r.image) AS is_cover FROM room_images i '
  + 'JOIN rooms r ON r.id=i.room_id WHERE i.room_id=? ORDER BY is_cover DESC, i.id', [roomId]);

exports.add = (roomId, value) => {
  if (db.val('SELECT COUNT(*) FROM room_images WHERE room_id=?', [roomId], 0) >= MAX_PER_ROOM) throw new BusinessError(`Mỗi phòng tối đa ${MAX_PER_ROOM} ảnh.`);
  const url = exports.save(value);
  if (!url) throw new BusinessError('Chưa chọn ảnh.');
  db.tx(() => {
    db.insert('room_images', { room_id: roomId, path: url });
    db.x('UPDATE rooms SET image=? WHERE id=? AND image IS NULL', [url, roomId]);   // ảnh đầu tiên làm bìa
  });
};

/** Luôn lọc theo cả room_id để không sửa nhầm ảnh của phòng khác. */
const find = (roomId, id) => {
  const img = db.q1('SELECT * FROM room_images WHERE id=? AND room_id=?', [id, roomId]);
  if (!img) throw new BusinessError('Không tìm thấy ảnh.');
  return img;
};

exports.setCover = (roomId, id) => db.x('UPDATE rooms SET image=? WHERE id=?', [find(roomId, id).path, roomId]);

exports.remove = (roomId, id) => {
  const img = find(roomId, id);
  db.tx(() => {
    db.x('DELETE FROM room_images WHERE id=?', [id]);
    // Xóa ảnh bìa thì ảnh còn lại đầu tiên lên làm bìa
    db.x('UPDATE rooms SET image=(SELECT path FROM room_images WHERE room_id=? ORDER BY id LIMIT 1) WHERE id=? AND image=?', [roomId, roomId, img.path]);
  });
  fs.rmSync(path.join(config.APP, img.path), { force: true });
};

/** Xóa file do web tải lên (không đụng ảnh mẫu trên Git). */
exports.deleteFile = (url) => {
  if (url && url.startsWith('/static/uploads/')) fs.rmSync(path.join(config.APP, url), { force: true });
};
