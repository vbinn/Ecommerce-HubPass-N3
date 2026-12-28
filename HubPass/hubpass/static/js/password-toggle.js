/* Nút ẩn/hiện mật khẩu */
(function () {
  var btn = document.querySelector('[data-toggle-pw]');
  if (!btn) return;
  var input = document.getElementById(btn.getAttribute('aria-controls'));
  btn.addEventListener('click', function () {
    var show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    btn.textContent = show ? 'Ẩn' : 'Hiện';
    btn.setAttribute('aria-pressed', show);
  });
})();
