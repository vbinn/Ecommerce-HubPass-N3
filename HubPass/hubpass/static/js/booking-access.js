'use strict';

document.querySelectorAll('.booking-access').forEach(function (ticket) {
  const button = ticket.querySelector('.booking-access-copy');
  const label = ticket.querySelector('.booking-access-label');
  const initialLabel = label.textContent;
  let resetTimer;
  let copying = false;

  button.addEventListener('click', async function () {
    if (copying) return;
    const code = ticket.querySelector('.codebox').textContent.trim();
    clearTimeout(resetTimer);
    copying = true;
    try {
      if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) throw new Error('Mã không hợp lệ');
      await navigator.clipboard.writeText(code);
      label.textContent = 'Đã sao chép!';
      resetTimer = setTimeout(() => { label.textContent = initialLabel; }, 2000);
    } catch {
      label.textContent = 'Hãy chọn mã 8 ký tự bên dưới rồi nhấn Ctrl+C hoặc chọn “Sao chép”.';
    } finally {
      copying = false;
    }
  });
});
