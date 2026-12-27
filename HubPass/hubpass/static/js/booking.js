/* Chọn khung giờ, báo giá trực tiếp (trang chi tiết phòng và giỏ đặt) */
(function () {
  'use strict';
  var H = window.HP; var box = H.$('#book-box'); var cart = H.$('#cart-box');
  if (!box && !cart) return;

  function params(o) { return Object.keys(o).filter(function (k) { return o[k] !== '' && o[k] != null; }).map(function (k) { return encodeURIComponent(k) + '=' + encodeURIComponent(o[k]); }).join('&'); }

  // ----- trang chi tiết phòng -----
  if (box) {
    var room = box.dataset.room, mode = box.dataset.mode;
    var dateEl = H.$('#f-date'), startEl = H.$('#f-start'), hoursEl = H.$('#f-hours'), peopleEl = H.$('#f-people'), slotsEl = H.$('#slots');
    var quoteEl = H.$('#quote'), goEl = H.$('#go');

    function loadSlots() {
      slotsEl.innerHTML = '<p class="muted small">Đang tải lịch trống…</p>';
      H.getJSON('/api/rooms/' + room + '/timeline?date=' + dateEl.value).then(function (d) {
        slotsEl.innerHTML = '';
        if (!d.slots.length) { slotsEl.innerHTML = '<p class="empty">' + (d.closed || 'Cơ sở không mở cửa ngày này.') + '</p>'; startEl.value = ''; update(); return; }
        d.slots.forEach(function (s) {
          var b = document.createElement('button'); b.type = 'button'; b.className = 'slot ' + s.state; b.textContent = s.start;
          b.setAttribute('aria-label', s.start + (s.state === 'free' ? ' còn trống' : ' không đặt được'));
          if (s.left != null) { var sm = document.createElement('small'); sm.textContent = s.left + ' chỗ'; b.appendChild(sm); }
          if (s.state !== 'free') b.disabled = true;
          if (s.start === startEl.value && s.state === 'free') b.classList.add('sel');
          b.addEventListener('click', function () {
            H.$$('.slot.sel', slotsEl).forEach(function (x) { x.classList.remove('sel'); });
            b.classList.add('sel'); startEl.value = s.start; update();
          });
          slotsEl.appendChild(b);
        });
        update();
      });
    }
    function update() {
      if (!startEl.value) { quoteEl.innerHTML = '<span class="muted">Chọn giờ bắt đầu để xem giá.</span>'; goEl.classList.add('disabled'); return; }
      var sc = H.$('[name=scope]:checked'); var q = { room: room, date: dateEl.value, start: startEl.value, hours: hoursEl.value, people: peopleEl ? peopleEl.value : 1, scope: sc ? sc.value : '' };
      H.getJSON('/api/quote?' + params(q)).then(function (d) {
        if (!d.ok) { quoteEl.innerHTML = '<span class="errtxt"></span>'; quoteEl.firstChild.textContent = d.error; goEl.classList.add('disabled'); return; }
        quoteEl.innerHTML = '<div class="price"></div><div class="small muted"></div>';
        quoteEl.firstChild.textContent = H.vnd(d.room_total);
        quoteEl.lastChild.textContent = d.discount_label ? 'Đã giảm ' + d.discount_percent + '% (' + d.discount_label + ')' : 'Chưa gồm voucher/đồ ăn';
        goEl.classList.remove('disabled'); goEl.href = '/book?' + params(q);
      });
    }
    H.$$('[name=scope]').forEach(function (r) { r.addEventListener('change', update); });
    [dateEl, hoursEl, peopleEl].forEach(function (el) { if (el) el.addEventListener('change', function () { if (el === dateEl) { startEl.value = ''; loadSlots(); } else update(); }); });
    loadSlots();
  }

  // ----- giỏ đặt: cập nhật tổng tiền theo voucher và món thêm -----
  if (cart) {
    var base = { room: cart.dataset.room, date: cart.dataset.date, start: cart.dataset.start, hours: cart.dataset.hours, people: cart.dataset.people, seats: cart.dataset.seats, scope: cart.dataset.scope };
    var fee = parseInt(cart.dataset.fee, 10) || 0, vEl = H.$('#voucher'), errEl = H.$('#sum-err'), btn = H.$('aside button[type=submit]', cart), blocked = btn.disabled, msgEl = H.$('#vmsg');
    var rows = H.$$('[data-price]'), seq = 0;
    function addons() { var t = 0, n = 0; rows.forEach(function (r) { var q = parseInt(r.value, 10) || 0; if (q > 0) { t += q * parseInt(r.dataset.price, 10); n += q; } }); return { total: t, n: n }; }
    function recalc() {
      var q = Object.assign({}, base, { voucher: vEl ? vEl.value.trim() : '' });
      var mine = ++seq;
      H.getJSON('/api/quote?' + params(q)).then(function (d) {
        if (mine !== seq) return; // bỏ kết quả cũ về trễ
        var a = addons();
        errEl.hidden = !!d.ok; btn.disabled = !d.ok || blocked;
        if (!d.ok) { errEl.textContent = d.error; return; }
        msgEl.className = 'small ' + (d.voucher_error ? 'errtxt' : 'muted');
        msgEl.textContent = d.voucher_error ? d.voucher_error : (d.voucher_discount ? 'Đã áp dụng voucher: -' + H.vnd(d.voucher_discount) : '');
        var addTotal = a.n ? a.total + fee : 0;
        H.$('#s-base').textContent = H.vnd(d.base_amount);
        H.$('#s-promo').textContent = '-' + H.vnd(d.promo_discount);
        H.$('#s-voucher').textContent = '-' + H.vnd(d.voucher_discount);
        H.$('#s-addons').textContent = H.vnd(addTotal);
        H.$('#s-total').textContent = H.vnd(d.room_total + addTotal);
      });
    }
    if (vEl) { var tm; vEl.addEventListener('input', function () { clearTimeout(tm); tm = setTimeout(recalc, 350); }); }
    rows.forEach(function (r) { r.addEventListener('input', recalc); });
    recalc();
  }
})();
