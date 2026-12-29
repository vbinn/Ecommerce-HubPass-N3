'use strict';
document.querySelectorAll('.profile-password button').forEach(button => {
  const input = document.getElementById(button.getAttribute('aria-controls'));
  const label = input.labels[0].textContent.toLowerCase();
  button.hidden = false;
  button.addEventListener('click', () => {
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    button.setAttribute('aria-label', (show ? 'Ẩn ' : 'Hiện ') + label);
  });
});
