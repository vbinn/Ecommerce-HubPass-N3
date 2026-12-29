/* Một lượt kiểm tra trạng thái tại một thời điểm, kể cả khi đổi phương thức. */
(function () {
  'use strict';
  const H = window.HP, box = H.$('#pay-box');
  if (!box) return;
  const path = '/pay/' + box.dataset.code, stat = H.$('#pay-status');
  const locked = H.$('#pay-locked'), options = H.$('#co-options');
  const left = Number(box.dataset.left);
  const deadline = (window.performance?.timeOrigin || Date.now()) + left * 1000;
  const expired = () => left > 0 && Date.now() >= deadline;
  let stopped = false, pending, timer, tick, check, retry, timeout, submitting = false;

  function navigate(url) {
    stopped = true;
    [timer, tick, check, retry, timeout].forEach(clearTimeout);
    if (options) options.hidden = true;
    location.replace(url);
  }

  function countdown() {
    if (stopped || !left) return;
    if (expired()) return navigate(path);
    const seconds = Math.ceil((deadline - Date.now()) / 1000);
    H.$('#co-time').textContent = [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
    H.$('#co-progress').value = seconds;
    tick = setTimeout(countdown, 500);
  }

  async function readStatus() {
    const r = await fetch('/api' + path + '/status', {
      cache: 'no-store', credentials: 'same-origin', headers: { Accept: 'application/json' },
      signal: window.AbortSignal?.timeout?.(8000),
    });
    if (r.status === 401 || r.status === 403 || r.status === 404 || r.redirected) return navigate(path);
    if (!r.ok) throw new Error('Không đọc được trạng thái');
    const d = await r.json();
    if (stopped) return;
    if (d.status === 'PAID') return navigate(d.next || path);
    if (!['PENDING', 'UNDERPAID'].includes(d.status) || expired() ||
        d.paid_amount !== Number(box.dataset.paid) || (box.dataset.amount && d.amount !== Number(box.dataset.amount))) {
      return navigate(path);
    }
    if (!locked && !submitting) {
      options.hidden = false;
      stat.textContent = 'Đang chờ xác nhận giao dịch';
    }
    return true;
  }

  function poll() {
    if (stopped || pending) return pending;
    clearTimeout(timer);
    let delay = 3000;
    pending = readStatus().catch(() => {
      delay = 5000;
      if (options) options.hidden = true;
      stat.textContent = 'Mất kết nối. Đang kiểm tra lại đơn, vui lòng chưa chuyển tiền.';
      return false;
    }).finally(() => {
      pending = null;
      if (!stopped) timer = setTimeout(poll, delay);
    });
    return pending;
  }

  if (locked) {
    const verify = () => H.postJSON(path + '/verify', {}).then(poll, poll);
    check = setTimeout(verify, 3000);
    retry = setTimeout(verify, 20000);
    timeout = setTimeout(() => {
      stat.textContent = 'Sau 60 giây, HubPass chưa xác nhận được giao dịch. Nếu đã chuyển tiền, vui lòng không chuyển lại và liên hệ cơ sở với mã ' + box.dataset.code + '. Hệ thống vẫn đang kiểm tra.';
      locked.remove();
      H.$('#pay-retry').hidden = false;
    }, 60000);
  }

  if (options) {
    const qr = H.$('#co-qr'), gateway = H.$('#gateway form');
    if (qr) {
      const failed = () => { qr.hidden = true; H.$('#co-qr-error').hidden = false; };
      qr.addEventListener('error', failed);
      if (qr.complete && !qr.naturalWidth) failed();
    }
    options.addEventListener('change', e => {
      if (e.target.name !== 'method' || submitting) return;
      for (const id of ['vietqr', 'gateway']) {
        const panel = H.$('#' + id);
        if (panel) panel.hidden = id !== e.target.value;
      }
      poll();
    });
    options.addEventListener('click', async e => {
      const button = e.target.closest('[data-clip]');
      if (!button) return;
      const feedback = H.$('#co-feedback');
      try {
        await navigator.clipboard.writeText(button.dataset.clip);
        feedback.textContent = 'Đã sao chép ' + button.closest('div').querySelector('dt').textContent.toLowerCase() + '.';
      } catch {
        feedback.textContent = 'Không thể sao chép tự động. Hãy chọn và sao chép thông tin thủ công.';
      }
    });
    if (gateway) gateway.addEventListener('submit', async e => {
      e.preventDefault();
      if (submitting || stopped || gateway.parentElement.hidden) return;
      submitting = true;
      options.hidden = true;
      stat.textContent = 'Đang kiểm tra số tiền trước khi chuyển sang SePay…';
      if (pending) await pending;
      if (!await poll() || stopped || expired()) { submitting = false; return; }
      stat.textContent = 'Đang chuyển sang SePay…';
      // Back hoặc tải lại khi đã rời trang phải qua bước xác minh trước khi cho trả lại.
      history.replaceState(null, '', path + '?payment=checking');
      gateway.submit();
      timeout = setTimeout(() => navigate(path + '?payment=checking'), 15000);
    });
  }
  window.addEventListener?.('pageshow', event => {
    if (event.persisted) navigate(location.href);
  });
  countdown();
  poll();
})();
