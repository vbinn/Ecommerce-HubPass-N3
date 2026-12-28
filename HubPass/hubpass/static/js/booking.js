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
    var quoteEl = H.$('#quote'), goEl = H.$('#go'), go2 = H.$('#go2'), seatEl = H.$('#seat-panel .seatmap');
    if (!dateEl) return;                                    // phòng đang bảo trì
    var seats = box.dataset.seats ? box.dataset.seats.split(',') : [], quoteSeq = 0, map = null;
    function bySeat() { var sc = H.$('[name=scope]:checked'); return !!seatEl && sc && sc.value === 'SEATS'; }
    function setGo(href, price) { [goEl, go2].forEach(function (g) { if (g) { g.classList.toggle('disabled', !href); g.href = href || '#'; } }); if (go2) go2.textContent = 'Tiếp tục đặt chỗ' + (price ? ' · ' + H.vnd(price) : ''); }
    function hint(t) { quoteEl.innerHTML = '<span class="muted"></span>'; quoteEl.firstChild.textContent = t; setGo(''); }
    function showSeats() { H.$('#seat-list').textContent = seats.join(', ') || 'chưa chọn'; }
    if (seatEl) {
      map = H.seatMap(seatEl, { selected: seats.slice(), idle: 'Chọn ngày và giờ bắt đầu để xem ghế trống.', onChange: function (s) { seats = s; showSeats(); update(); } });
      showSeats();
    }
    function loadMap() {
      if (!map) return;
      H.$('#seat-panel').hidden = !bySeat(); H.$('#people-field').hidden = bySeat();
      map.load(bySeat() && startEl.value ? { date: dateEl.value, start: startEl.value, hours: hoursEl.value } : null);
    }

    function loadSlots() {
      slotsEl.innerHTML = '<p class="muted small">Đang tải lịch trống…</p>';
      H.getJSON('/api/rooms/' + room + '/timeline?date=' + dateEl.value).then(function (d) {
        slotsEl.innerHTML = '';
        if (!d.slots.length) { slotsEl.innerHTML = '<p class="empty">' + (d.closed || 'Cơ sở không mở cửa ngày này.') + '</p>'; startEl.value = ''; loadMap(); update(); return; }
        d.slots.forEach(function (s) {
          var b = document.createElement('button'); b.type = 'button'; b.className = 'slot ' + s.state; b.textContent = s.start;
          b.setAttribute('aria-label', s.start + (s.state === 'free' ? ' còn trống' : ' không đặt được'));
          if (s.left != null) { var sm = document.createElement('small'); sm.textContent = s.left + ' chỗ'; b.appendChild(sm); }
          if (s.state !== 'free') b.disabled = true;
          if (s.start === startEl.value && s.state === 'free') b.classList.add('sel');
          b.addEventListener('click', function () {
            H.$$('.slot.sel', slotsEl).forEach(function (x) { x.classList.remove('sel'); });
            b.classList.add('sel'); startEl.value = s.start; loadMap(); update();
          });
          slotsEl.appendChild(b);
        });
        loadMap(); update();
      });
    }
    function update() {
      var mine = ++quoteSeq;
      if (!startEl.value) { hint('Chọn giờ bắt đầu để xem giá.'); return; }
      if (bySeat() && !seats.length) { hint('Chọn ghế trên sơ đồ để xem giá.'); return; }
      var sc = H.$('[name=scope]:checked'); var q = { room: room, date: dateEl.value, start: startEl.value, hours: hoursEl.value, people: bySeat() ? seats.length : peopleEl ? peopleEl.value : 1, seat_codes: bySeat() ? seats.join(',') : '', scope: sc ? sc.value : '' };
      H.getJSON('/api/quote?' + params(q)).then(function (d) {
        if (mine !== quoteSeq) return;                      // bỏ kết quả cũ về trễ
        if (!d.ok) { quoteEl.innerHTML = '<span class="errtxt"></span>'; quoteEl.firstChild.textContent = d.error; setGo(''); return; }
        quoteEl.innerHTML = '<div class="price"></div><div class="small muted"></div>';
        quoteEl.firstChild.textContent = H.vnd(d.room_total);
        quoteEl.lastChild.textContent = d.discount_label ? 'Đã giảm ' + d.discount_percent + '% (' + d.discount_label + ')' : 'Chưa gồm voucher/đồ ăn';
        setGo('/book?' + params(q), d.room_total);
      });
    }
    H.$$('[name=scope]').forEach(function (r) { r.addEventListener('change', function () { loadMap(); update(); }); });
    [dateEl, hoursEl, peopleEl].forEach(function (el) { if (el) el.addEventListener('change', function () { if (el === dateEl) { startEl.value = ''; loadSlots(); } else { if (el === hoursEl) loadMap(); update(); } }); });
    loadSlots();
  }

  // ----- giỏ đặt: cập nhật tổng tiền theo voucher và món thêm -----
  if (cart) {
    var base = { room: cart.dataset.room, date: cart.dataset.date, start: cart.dataset.start, hours: cart.dataset.hours, people: cart.dataset.people, seats: cart.dataset.seats, seat_codes: cart.dataset.seatCodes, scope: cart.dataset.scope };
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
