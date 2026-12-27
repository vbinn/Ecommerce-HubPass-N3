/* Đếm ghế đang chọn và không cho chọn quá giới hạn. Server vẫn kiểm tra lại. */
(function () {
  var form = document.querySelector('[data-seat-form]');
  if (!form) return;
  var label = form.querySelector('[data-seat-count]'), max = +form.dataset.max;
  form.addEventListener('change', function (e) {
    var on = form.querySelectorAll('input[type=checkbox]:checked');
    if (on.length > max) { e.target.checked = false; return; }
    var codes = Array.prototype.map.call(on, function (i) { return i.name.slice(2); });
    label.textContent = codes.length ? 'Đã chọn ' + codes.length + ' ghế: ' + codes.join(', ') : 'Chưa chọn ghế';
  });
})();
