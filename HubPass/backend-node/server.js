'use strict';
/** Chạy HubPass bằng Node.js:  npm start   →  http://127.0.0.1:5000 */
const [major, minor] = process.versions.node.split('.').map(Number);
if (major < 22 || (major === 22 && minor < 13)) {
  console.error(`Cần Node.js 22.13 trở lên (đang dùng ${process.versions.node}). Tải bản LTS tại https://nodejs.org`);
  process.exit(1);
}
// SQLite có sẵn trong Node vẫn in một dòng "ExperimentalWarning"; ẩn riêng dòng đó cho gọn màn hình
const emit = process.emitWarning;
process.emitWarning = (w, ...a) => (String(w).includes('SQLite is an experimental') ? undefined : emit.call(process, w, ...a));

const config = require('./src/config');
const app = require('./src/app').createApp();
app.listen(config.PORT, config.HOST, (err) => { if (!err) console.log(`HubPass (Node.js) đang chạy tại http://${config.HOST}:${config.PORT}\nCSDL: ${config.DATABASE}`); })
  .on('error', (e) => {
    console.error(e.code === 'EADDRINUSE' ? `Cổng ${config.PORT} đang bận. Hãy tắt chương trình đang dùng cổng này (có thể là một cửa sổ npm start khác) hoặc đặt PORT khác trong file .env.` : e);
    process.exit(1);
  });
