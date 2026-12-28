/* Bấm vào ô mã giảm giá thì xổ danh sách; chọn một mã sẽ điền vào ô và tính lại tổng tiền. */
(function () {
  var input = document.querySelector('#voucher'), list = document.querySelector('#voucher-list');
  if (!input || !list) return;
  function open() { list.hidden = false; }
  input.addEventListener('focus', open);
  input.addEventListener('click', open);
  list.addEventListener('click', function (e) {
    var b = e.target.closest('button[data-code]');
    if (!b || b.disabled) return;
    input.value = b.dataset.code;
    input.dispatchEvent(new Event('input'));
    list.hidden = true;
  });
  document.addEventListener('click', function (e) { if (e.target !== input && !list.contains(e.target)) list.hidden = true; });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') list.hidden = true; });
})();
