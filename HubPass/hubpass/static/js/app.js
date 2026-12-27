/* HubPass – hành vi chung (không dùng script nội tuyến vì CSP chỉ cho phép 'self') */
(function () {
  'use strict';
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };

  // Menu di động
  var mb = $('.menu-btn');
  if (mb) mb.addEventListener('click', function () {
    var h = $('.site-header'); var open = h.classList.toggle('open'); mb.setAttribute('aria-expanded', open);
  });

  // Sidebar admin: ngăn kéo trên màn hình nhỏ, nhớ nhóm đã thu gọn, đưa mục đang mở vào tầm nhìn
  var side = $('#side');
  if (side) {
    var so = $('#side-open'), shade = $('#side-shade'), rest = [$('.site-header'), $('.side-top'), $('.shell-main'), $('.skip')];
    var setSide = function (open) {
      if (open === side.classList.contains('open')) return;
      side.classList.toggle('open', open); shade.hidden = !open; so.setAttribute('aria-expanded', open);
      document.body.style.overflow = open ? 'hidden' : '';
      rest.forEach(function (el) { if (el) el.inert = open; });
      (open ? $('#side-close') : so).focus();
    };
    so.addEventListener('click', function () { setSide(true); });
    $('#side-close').addEventListener('click', function () { setSide(false); });
    shade.addEventListener('click', function () { setSide(false); });
    document.addEventListener('keydown', function (e) { if (e.key === 'Escape') setSide(false); });
    window.matchMedia('(min-width: 1001px)').addEventListener('change', function (e) { if (e.matches) setSide(false); });
    var KEY = 'hp-side', shut = [];
    try { shut = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { /* trình duyệt chặn lưu trữ */ }
    var cur = $('a[aria-current]', side);
    $$('details', side).forEach(function (d) {
      if (shut.indexOf(d.dataset.group) >= 0 && !(cur && d.contains(cur))) d.open = false;
      $('summary', d).addEventListener('click', function () {
        setTimeout(function () {
          var ids = $$('details:not([open])', side).map(function (x) { return x.dataset.group; });
          try { localStorage.setItem(KEY, JSON.stringify(ids)); } catch (e) { /* bỏ qua */ }
        });
      });
    });
    if (cur && cur.offsetTop + cur.offsetHeight > side.clientHeight) side.scrollTop = cur.offsetTop - side.clientHeight / 2;
  }

  // Xác nhận trước khi thao tác nguy hiểm
  document.addEventListener('submit', function (e) {
    var m = e.target.getAttribute('data-confirm');
    if (m && !window.confirm(m)) e.preventDefault();
  });
  document.addEventListener('click', function (e) {
    var t = e.target.closest('[data-confirm-click]');
    if (t && !window.confirm(t.getAttribute('data-confirm-click'))) e.preventDefault();
    var c = e.target.closest('[data-copy]');
    if (c && navigator.clipboard) { navigator.clipboard.writeText(c.getAttribute('data-copy')); c.textContent = 'Đã sao chép'; }
    var tg = e.target.closest('[data-toggle]');
    if (tg) { var el = $(tg.getAttribute('data-toggle')); if (el) { el.hidden = !el.hidden; tg.setAttribute('aria-expanded', !el.hidden); } }
  });
  $$('[data-autosubmit]').forEach(function (el) { el.addEventListener('change', function () { el.form.submit(); }); });

  // Đếm ngược (giữ chỗ). data-countdown = số giây còn lại tại thời điểm tải trang
  $$('[data-countdown]').forEach(function (el) {
    var end = Date.now() + parseInt(el.getAttribute('data-countdown'), 10) * 1000;
    function tick() {
      var s = Math.max(0, Math.round((end - Date.now()) / 1000));
      el.textContent = String(Math.floor(s / 60)).padStart(2, '0') + ':' + String(s % 60).padStart(2, '0');
      if (s <= 0) { el.classList.remove('pulse'); if (el.getAttribute('data-reload') !== null) setTimeout(function () { location.reload(); }, 1200); return; }
      setTimeout(tick, 500);
    }
    tick();
  });

  // Đồng hồ trực tiếp cho màn hình nhân viên
  $$('[data-clock]').forEach(function (el) {
    function t() { el.textContent = new Date().toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit', second: '2-digit' }); }
    t(); setInterval(t, 1000);
  });

  // Tự tải lại màn hình hàng đợi/bảng phòng
  $$('[data-refresh]').forEach(function (el) {
    setTimeout(function () { if (!document.hidden) location.reload(); }, parseInt(el.getAttribute('data-refresh'), 10) * 1000);
  });

  // Bảng giờ trên điện thoại: cuộn tới giờ còn đặt được đầu tiên
  var bd = $('.board'), fc = bd && $('.cell:not(.past)', bd);
  if (fc && bd.scrollWidth > bd.clientWidth) bd.scrollLeft = Math.max(0, fc.offsetLeft - 130);

  window.HP = {
    csrf: function () { var m = $('meta[name=csrf-token]'); return m ? m.content : ''; },
    getJSON: function (url) { return fetch(url, { headers: { 'Accept': 'application/json' }, credentials: 'same-origin' }).then(function (r) { return r.json(); }); },
    postJSON: function (url, body, extra) {
      var h = { 'Content-Type': 'application/json', 'X-CSRF-Token': window.HP.csrf() };
      for (var k in (extra || {})) h[k] = extra[k];
      return fetch(url, { method: 'POST', headers: h, body: JSON.stringify(body), credentials: 'same-origin' }).then(function (r) { return r.json(); });
    },
    vnd: function (n) { return Math.round(n).toLocaleString('vi-VN') + 'đ'; },
    $: $, $$: $$
  };
})();
