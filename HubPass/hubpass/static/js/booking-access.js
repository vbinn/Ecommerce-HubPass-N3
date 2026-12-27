'use strict';

document.querySelectorAll('.booking-access').forEach(function (ticket) {
  const button = ticket.querySelector('.booking-access-copy');
  const label = ticket.querySelector('.booking-access-label');
  const initialLabel = label.textContent;
  let resetTimer;
  let copying = false;
  let retired = false;

  button.addEventListener('click', async function () {
    if (copying || retired) return;
    const code = ticket.querySelector('.codebox').textContent.trim();
    clearTimeout(resetTimer);
    copying = true;
    try {
      if (!/^[A-HJ-NP-Z2-9]{8}$/.test(code)) throw new Error('Mã không hợp lệ');
      await navigator.clipboard.writeText(code);
      if (retired) return;
      label.textContent = 'Đã sao chép!';
      resetTimer = setTimeout(() => { label.textContent = initialLabel; }, 2000);
    } catch {
      label.textContent = 'Hãy chọn mã 8 ký tự bên dưới rồi nhấn Ctrl+C hoặc chọn “Sao chép”.';
    } finally {
      copying = false;
    }
  });

  const badge = ticket.querySelector('.booking-access-time');
  if (!badge) return;

  function show(text, color) {
    if (badge.textContent === text) return;
    badge.className = 'badge booking-access-time ' + color;
    badge.textContent = text;
  }

  // HubPass lưu UTC tới giây. Giờ hiển thị trên vé đã được backend đổi sang giờ Việt Nam.
  function utc(value) {
    return Date.parse(value.replace(' ', 'T') + 'Z');
  }

  let timer;
  let request;
  function unverified() {
    show('Chưa xác minh được hiệu lực', '');
  }

  function retireTicket() {
    retired = true;
    clearTimeout(resetTimer);
    button.disabled = true;
    ticket.replaceChildren(ticket.querySelector('h2'), badge);
    show('Đã hết hiệu lực', 'b-bad');
  }

  async function syncTime() {
    if (retired) return;
    clearTimeout(timer);
    request?.abort();
    request = null;
    if (!navigator.onLine) {
      unverified();
      return;
    }
    if (document.hidden) {
      show('Đang kiểm tra thời gian…', '');
      return;
    }

    const controller = new AbortController();
    request = controller;
    const timeout = setTimeout(() => controller.abort(), 5000);
    const options = { cache: 'no-store', signal: controller.signal, redirect: 'error' };
    let delay = 10000;
    try {
      // Kiểm tra lại đúng vé đang mở để nhận biết thu hồi, cấp lại hoặc đổi lịch.
      const page = await fetch(location.pathname, options);
      if (!page.ok) throw new Error();
      const html = await page.text();
      if (request !== controller || document.hidden) return;
      const latest = new DOMParser().parseFromString(html, 'text/html');
      const current = latest.querySelector('.booking-access-time');
      if (!current || current.dataset.codeId !== badge.dataset.codeId) {
        retireTicket();
        return;
      }
      const health = await fetch('/healthz', options);
      if (!health.ok) throw new Error();
      const clock = await health.json();
      if (request !== controller || document.hidden) return;
      const now = utc(clock.time);
      const from = utc(current.dataset.from);
      const until = utc(current.dataset.until);
      if (![now, from, until].every(Number.isFinite) || from > until) throw new Error();

      if (current.dataset.from !== badge.dataset.from || current.dataset.until !== badge.dataset.until) {
        const dates = latest.querySelectorAll('.booking-access-validity dd');
        ticket.querySelectorAll('.booking-access-validity dd').forEach((field, index) => {
          field.textContent = dates[index].textContent;
        });
        badge.dataset.from = current.dataset.from;
        badge.dataset.until = current.dataset.until;
      }
      if (now < from) {
        show('Chưa đến giờ sử dụng', 'b-warn');
        delay = Math.min(delay, from - now);
      } else if (now <= until) {
        show('Đang trong khung giờ hiệu lực', 'b-ok');
        // Backend chấp nhận cả giây valid_until.
        delay = Math.min(delay, until + 1000 - now);
      } else {
        show('Đã hết hiệu lực', 'b-bad');
      }
    } catch {
      if (request === controller) unverified();
    } finally {
      clearTimeout(timeout);
      if (request === controller && !retired && !document.hidden && navigator.onLine) {
        timer = setTimeout(syncTime, delay);
      }
    }
  }

  document.addEventListener('visibilitychange', syncTime);
  window.addEventListener('offline', syncTime);
  window.addEventListener('online', syncTime);
  syncTime();
});
