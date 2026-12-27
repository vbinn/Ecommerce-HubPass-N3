'use strict';
/** Thông báo trong web + email (ghi hộp thư đi, in ra console; gửi SMTP nếu có cấu hình). */
const clock = require('../clock');
const config = require('../config');
const db = require('../db');

exports.notifyUser = (userId, kind, title, body = '', link = null, { email = false } = {}) => {
  if (!userId) return;
  db.insert('notifications', { user_id: userId, kind, title, body, link, created_at: clock.nowDb() });
  if (!email) return;
  const u = db.q1('SELECT email FROM users WHERE id=?', [userId]);
  if (u) exports.sendEmail(u.email, title, body + (link ? `\n\n${config.BASE_URL}${link}` : ''));
};

exports.notifyRoles = (roles, kind, title, body = '', link = null) => {
  for (const u of db.q(`SELECT id FROM users WHERE role IN (${roles.map(() => '?').join(',')}) AND status='ACTIVE'`, roles)) {
    db.insert('notifications', { user_id: u.id, kind, title, body, link, created_at: clock.nowDb() });
  }
};

exports.sendEmail = (to, subject, body) => {
  db.insert('email_outbox', { to_email: to, subject, body, status: 'LOGGED', created_at: clock.nowDb() });
  if (config.TESTING) return;
  console.log(`[EMAIL] -> ${to} | ${subject}`);
  if (!config.SMTP_HOST) return;
  // Gửi nền: lỗi email không được làm hỏng nghiệp vụ
  require('nodemailer').createTransport({
    host: config.SMTP_HOST, port: config.SMTP_PORT, secure: false, requireTLS: true, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 8000,
    auth: config.SMTP_USER ? { user: config.SMTP_USER, pass: config.SMTP_PASSWORD } : undefined,
  }).sendMail({ from: config.SMTP_FROM, to, subject, text: body }).catch((e) => console.error(`[EMAIL ERROR] ${e.message}`));
};
