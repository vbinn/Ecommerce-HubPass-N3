'use strict';
const test = require('node:test');
const assert = require('node:assert');
const h = require('./helper');
const db = require('../src/db');

const jpeg = 'data:image/jpeg;base64,' + Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 0]).toString('base64');

test('ảnh món: admin tải lên, khách thấy ở thực đơn, xóa được', async () => {
  const stop = await h.start();
  try {
    const c = await h.Client.as('admin'), id = db.val("SELECT id FROM fnb_items WHERE status!='HIDDEN' ORDER BY id LIMIT 1");
    const img = () => db.val('SELECT image FROM fnb_items WHERE id=?', [id]);
    await c.post(`/admin/fnb_items/${id}/image`, { image: jpeg });
    const url = img();
    assert.ok(url);
    assert.ok((await c.get('/menu')).text.includes(url));
    await c.post(`/admin/fnb_items/${id}/image`, { remove: '1' });
    assert.strictEqual(img(), null);
  } finally { stop(); }
});
