/* Hiện pop-up flash sale 1 lần trên mỗi trình duyệt; có khuyến mãi mới thì hiện lại. */
(function () {
  var box = document.querySelector('.flash-pop');
  if (!box || !box.showModal) return;
  var key = 'hubpass-flash-' + box.dataset.flash;
  try { if (localStorage.getItem(key)) return; } catch (e) { /* trình duyệt chặn lưu trữ thì vẫn hiện */ }
  box.showModal();
  try { localStorage.setItem(key, '1'); } catch (e) { /* bỏ qua */ }
  box.querySelectorAll('[data-flash-close]').forEach(function (b) { b.addEventListener('click', function () { box.close(); }); });
  box.addEventListener('click', function (e) { if (e.target === box) box.close(); }); // bấm ra ngoài
})();
