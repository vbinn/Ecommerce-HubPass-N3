/* Rê chuột (hoặc dùng phím Tab) vào dòng loại phòng nào trên bảng giờ thì hiện ảnh loại đó. */
(function () {
  var faces = document.querySelectorAll('.cube .face');
  document.querySelectorAll('.board tr[data-type]').forEach(function (row) {
    function show() {
      faces.forEach(function (f) { f.classList.toggle('on', f.dataset.type === row.dataset.type); });
    }
    row.addEventListener('mouseenter', show);
    row.addEventListener('focusin', show);
  });
})();
