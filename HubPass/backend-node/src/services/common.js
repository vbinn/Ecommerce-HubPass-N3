'use strict';
/** Lỗi nghiệp vụ và hàm tiện ích dùng chung. */
const crypto = require('node:crypto');
const { round } = require('../py');

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';        // bỏ ký tự dễ nhầm: I O 0 1

/** Thông điệp có thể hiển thị trực tiếp cho người dùng. */
class BusinessError extends Error {}
/** Trùng lịch hoặc hết chỗ. */
class ConflictError extends BusinessError {}
class VoucherError extends BusinessError {}

const genCode = (prefix = '', n = 8) => prefix + Array.from({ length: n }, () => ALPHABET[crypto.randomInt(ALPHABET.length)]).join('');
/** Làm tròn tiền đến bội số của step (mặc định 1.000đ). */
const roundK = (n, step = 1000) => round(n / step) * step;
/** Bảng CSDL ứng với loại đối tượng được thanh toán. */
const REF_TABLE = { booking: 'bookings', combo_order: 'combo_orders', fnb_order: 'fnb_orders' };

module.exports = { BusinessError, ConflictError, VoucherError, genCode, roundK, REF_TABLE };
