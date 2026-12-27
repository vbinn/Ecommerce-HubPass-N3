'use strict';
/** Xóa CSDL hiện tại và tạo lại dữ liệu mẫu. Hãy tắt server trước.  Chạy: npm run reset-db */
const fs = require('node:fs');
const config = require('../src/config');

for (const ext of ['', '-wal', '-shm']) fs.rmSync(config.DATABASE + ext, { force: true });
require('../src/app').createApp({ BACKGROUND_JOBS: false });
require('../src/db').close();
console.log('Đã tạo lại CSDL mẫu tại', config.DATABASE);
