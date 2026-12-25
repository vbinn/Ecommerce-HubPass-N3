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
    function draw(d) {
      var focus = grid.contains(document.activeElement) ? document.activeElement.dataset.seat : null;
      grid.textContent = '';
      d.rows.forEach(function (r) {
        var row = document.createElement('div'), name = document.createElement('span');
        row.className = 'seat-row'; row.setAttribute('role', 'group'); row.setAttribute('aria-label', 'Hàng ' + r.name);
        name.className = 'seat-name'; name.textContent = r.name; name.setAttribute('aria-hidden', 'true'); row.appendChild(name);
        r.seats.forEach(function (s, i) {
          var b = document.createElement('button'), busy = d.taken.indexOf(s) >= 0;
          b.type = 'button'; b.className = 'seat' + (busy ? ' busy' : '') + (i === 5 ? ' aisle' : ''); b.dataset.seat = s;
          b.textContent = busy ? '×' : i + 1; b.disabled = busy; b.title = 'Ghế ' + s;
          b.setAttribute('aria-label', 'Ghế ' + s + (busy ? ', đã có người' : ', còn trống'));
          b.addEventListener('click', function () { pick(s); });
          row.appendChild(b);
        });
        grid.appendChild(row);
      });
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
        var lost = sel.filter(function (s) { return d.taken.indexOf(s) >= 0; });
        if (lost.length) {
          sel = sel.filter(function (s) { return lost.indexOf(s) < 0; }); changed();
          say('Ghế ' + lost.join(', ') + ' đã có người chọn. Bạn chọn ghế khác nhé.');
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
