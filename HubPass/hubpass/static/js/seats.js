/* Sơ đồ chọn ghế khu học chung (trang phòng, trang combo, quầy lễ tân) */
(function () {
  'use strict';
  var H = window.HP;

  /** opts: max (số ghế tối đa), selected (mảng ghế chọn sẵn), idle (lời nhắc khi chưa có giờ), onChange(mảng ghế) */
  H.seatMap = function (root, opts) {
    var grid = H.$('.seat-grid', root), msg = H.$('.seat-msg', root);
    var sel = opts.selected || [], query = null, left = Infinity, seq = 0;

    function say(t) { if (msg.textContent !== t) msg.textContent = t; }
    function paint() {
      H.$$('.seat', grid).forEach(function (b) {
        var on = sel.indexOf(b.dataset.seat) >= 0;
        b.classList.toggle('sel', on); b.setAttribute('aria-pressed', on);
      });
    }
    function changed() { paint(); if (opts.onChange) opts.onChange(sel.slice()); }
    function pick(code) {
      var i = sel.indexOf(code), limit = Math.min(opts.max || Infinity, left);
      if (i >= 0) sel.splice(i, 1);
      else if (left <= 0) { say('Khung giờ này đã hết suất.'); return; }
      else if (opts.max === 1) sel = [code];
      else if (sel.length >= limit) { say('Khung giờ này chỉ còn đặt được ' + limit + ' ghế.'); return; }
      else sel.push(code);
      say(''); changed();
    }
    function el(cls, text, parent) {
      var n = document.createElement('div'); n.className = cls;
      if (text) n.textContent = text;
      if (parent) parent.appendChild(n);
      return n;
    }
    var KIND = { bar: 'bàn bar cạnh cửa kính', long: 'bàn dài ', cafe: 'bàn cafe ' };
    function seat(s, t, taken) {
      var b = document.createElement('button'), busy = taken.indexOf(s) >= 0, place = KIND[t.kind] + (t.kind === 'bar' ? '' : t.name + (t.kind === 'cafe' ? ', khu combo' : ''));
      b.type = 'button'; b.className = 'seat' + (busy ? ' busy' : ''); b.dataset.seat = s; b.disabled = busy;
      b.textContent = busy ? '×' : s.replace(/^.*-/, ''); b.title = 'Ghế ' + s;
      b.setAttribute('aria-label', 'Ghế ' + s + ', ' + place + (busy ? ', đã đặt' : ', còn trống'));
      b.addEventListener('click', function () { pick(s); });
      return b;
    }
    /** Một bàn: nửa số ghế phía trên, nửa phía dưới, mặt bàn ở giữa */
    function table(t, taken, parent) {
      var box = el('tb tb-' + t.kind, '', parent), half = Math.ceil(t.seats.length / 2);
      box.setAttribute('role', 'group'); box.setAttribute('aria-label', (t.kind === 'long' ? 'Bàn dài ' : 'Bàn cafe ') + t.name);
      [t.seats.slice(0, half), t.seats.slice(half)].forEach(function (list, i) {
        var side = el('tb-side', '', box);
        list.forEach(function (s) { side.appendChild(seat(s, t, taken)); });
        if (!i) el('tb-top', t.name, box);
      });
    }
    function bar(t, taken, parent) {
      var box = el('bar', '', parent), col;
      box.setAttribute('role', 'group'); box.setAttribute('aria-label', 'Bàn bar cạnh cửa kính, có ổ cắm');
      el('bar-glass', 'Cửa kính · Ổ cắm', box);
      col = el('bar-seats', '', box);
      if (t) t.seats.forEach(function (s) { col.appendChild(seat(s, t, taken)); });
    }
    function draw(d) {
      var focus = grid.contains(document.activeElement) ? document.activeElement.dataset.seat : null;
      var wrap = grid.parentNode, x = wrap.scrollLeft, of = function (k) { return d.tables.filter(function (t) { return t.kind === k; }); }, bars = of('bar');
      grid.textContent = '';
      var plan = el('plan', '', grid), mid, zone;
      el('seat-front', 'Lối vào · Quầy lễ tân & nước', plan);
      bar(bars[0], d.taken, plan);
      mid = el('mid', '', plan);
      zone = el('zone-long', '', mid);
      of('long').forEach(function (t) { table(t, d.taken, zone); });
      el('walk', 'Lối đi', mid);
      zone = el('zone-cafe', '', mid);
      el('zone-name', 'Khu Combo / Vãng lai', zone);
      of('cafe').forEach(function (t) { table(t, d.taken, zone); });
      bar(bars[1], d.taken, plan);
      wrap.scrollLeft = x;
      var f = focus && H.$('[data-seat="' + focus + '"]', grid);
      if (f && !f.disabled) f.focus({ preventScroll: true });
    }
    function load(q, quiet) {
      var mine = ++seq; query = q;
      if (!q) { grid.textContent = ''; left = Infinity; say(opts.idle || ''); return; }
      var qs = Object.keys(q).map(function (k) { return k + '=' + encodeURIComponent(q[k]); }).join('&');
      if (!quiet) say('Đang tải sơ đồ ghế…');
      H.getJSON('/api/rooms/' + root.dataset.room + '/seats?' + qs).then(function (d) {
        if (mine !== seq) return;                           // bỏ kết quả cũ về trễ
        if (!d.ok) { grid.textContent = ''; sel = []; changed(); say(d.error); return; }
        left = d.left; draw(d);
        // ghế vừa bị người khác giữ, hoặc mã ghế không có trên sơ đồ này
        var lost = sel.filter(function (s) { return d.taken.indexOf(s) >= 0 || !H.$('[data-seat="' + s + '"]', grid); });
        if (lost.length) {
          sel = sel.filter(function (s) { return lost.indexOf(s) < 0; }); changed();
          say('Ghế ' + lost.join(', ') + ' không còn trống. Bạn chọn ghế khác nhé.');
        } else { paint(); if (!quiet) say(left <= 0 ? 'Khung giờ này đã hết suất.' : ''); }
      }).catch(function () { if (mine === seq && !quiet) say('Không tải được sơ đồ ghế. Hãy tải lại trang.'); });
    }
    // cập nhật ghế người khác vừa giữ
    setInterval(function () { if (query && !document.hidden && root.offsetParent) load(query, true); }, 20000);
    return { load: load, clear: function () { sel = []; changed(); }, count: function () { return sel.length; } };
  };

  // ----- combo (khách mua online và bán tại quầy): một ghế cho cả ngày -----
  var day = H.$('[data-seat-day]');
  if (day) {
    H.seatMap(day, { max: 1, onChange: function (s) {
      H.$$('[name=seat]').forEach(function (i) { i.value = s[0] || ''; });
      H.$$('[data-seat-label]').forEach(function (l) { l.textContent = s[0] || 'hệ thống tự xếp'; });
    } }).load({ date: day.dataset.seatDay });
  }

  // ----- khách vãng lai: sơ đồ chỉ hiện khi chọn khu học chung và đặt theo ghế -----
  var walk = H.$('[data-seat-walkin]');
  if (walk) {
    var form = walk.closest('form'), el = form.elements;
    var map = H.seatMap(walk, { selected: el.seat_codes.value ? el.seat_codes.value.split(',') : [], onChange: function (s) {
      el.seat_codes.value = s.join(',');
      H.$('[data-seat-label]', form).textContent = s.join(', ') || 'hệ thống tự xếp';
      if (s.length) el.people.value = s.length;
    } });
    var refresh = function () {
      var on = el.room.value === walk.dataset.room && el.scope.value === 'SEATS';
      walk.hidden = !on;
      if (!on) { map.clear(); map.load(null); }
      else if (el.date.value && el.start.value) map.load({ date: el.date.value, start: el.start.value, hours: el.hours.value });
    };
    ['room', 'scope', 'date', 'start', 'hours'].forEach(function (n) { el[n].addEventListener('change', refresh); });
    // sửa tay số ghế khác với sơ đồ thì bỏ chọn, để hệ thống tự xếp đủ số mới
    el.people.addEventListener('change', function () { if (map.count() && +el.people.value !== map.count()) map.clear(); });
    refresh();
  }
})();
