/* Trang thanh toán: kiểm tra trạng thái định kỳ, tự chuyển khi đã thanh toán */
(function () {
  'use strict';
  var H = window.HP; var box = H.$('#pay-box'); if (!box) return;
  var code = box.dataset.code, stat = H.$('#pay-status');
  function poll() {
    H.getJSON('/api/pay/' + code + '/status').then(function (d) {
      if (d.status === 'PAID') { stat.textContent = 'Đã nhận thanh toán. Đang chuyển trang…'; stat.className = 'badge b-ok'; setTimeout(function () { location.href = d.next || location.href; }, 900); return; }
      if (d.status === 'EXPIRED' || d.status === 'CANCELLED') { stat.textContent = 'Đơn đã hết hạn hoặc đã hủy.'; stat.className = 'badge b-bad'; setTimeout(function () { location.reload(); }, 1500); return; }
      // QR và số tiền trên trang tính theo phần còn thiếu: có tiền mới vào thì tải lại để khách không quét nhầm số cũ
      if (d.paid_amount !== parseInt(box.dataset.paid, 10)) { location.reload(); return; }
      if (d.status === 'UNDERPAID') { stat.textContent = 'Đã nhận ' + H.vnd(d.paid_amount) + ', còn thiếu ' + H.vnd(d.amount - d.paid_amount); stat.className = 'badge b-warn'; }
      setTimeout(poll, 3000);
    }).catch(function () { setTimeout(poll, 5000); });
  }
  poll();
})();
