'use strict';
const passwordField = document.getElementById('password');
const togglePassword = document.getElementById('toggle-password');
togglePassword.hidden = false;
togglePassword.addEventListener('click', () => {
  const show = passwordField.type === 'password';
  passwordField.type = show ? 'text' : 'password';
  togglePassword.setAttribute('aria-label', show ? 'Ẩn mật khẩu' : 'Hiện mật khẩu');
});
