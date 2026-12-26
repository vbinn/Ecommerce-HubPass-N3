'use strict';
const test = require('node:test');
const assert = require('node:assert');
const h = require('./helper');
const db = require('../src/db');
const roomImage = require('../src/services/roomImage');

const jpeg = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]).toString('base64');

test('ảnh phòng: ảnh đầu làm bìa, đổi bìa, xóa bìa, từ chối tệp giả', async () => {
  const stop = await h.start();
  try {
    const id = h.room().id, cover = () => db.val('SELECT image FROM rooms WHERE id=?', [id]);
    roomImage.add(id, jpeg);
    roomImage.add(id, jpeg);
    const [a, b] = roomImage.list(id);
    assert.strictEqual(cover(), a.path);
    roomImage.setCover(id, b.id);
    assert.strictEqual(cover(), b.path);
    assert.throws(() => roomImage.setCover(id + 1, b.id));       // không đụng ảnh phòng khác
    assert.throws(() => roomImage.add(id, 'data:image/jpeg;base64,aGVsbG8='));
    const admin = await h.Client.as('admin');
    assert.ok((await admin.get(`/rooms/${id}`)).text.includes(`src="${b.path}" alt`));
    roomImage.remove(id, b.id);
    assert.strictEqual(cover(), a.path);
    roomImage.remove(id, a.id);
    assert.strictEqual(cover(), null);
  } finally { stop(); }
});
