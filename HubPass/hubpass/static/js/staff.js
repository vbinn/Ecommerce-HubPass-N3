/* Màn hình nhân viên: quét QR bằng camera (nếu trình duyệt hỗ trợ BarcodeDetector), thiết bị cửa mô phỏng */
(function () {
  'use strict';
  var H = window.HP;
  var btn = H.$('#scan-btn');
  if (btn) {
    var video = H.$('#scan-video'), input = H.$('#code'), stream = null, timer = null;
    if (!('BarcodeDetector' in window) || !navigator.mediaDevices) { btn.hidden = true; }
    btn.addEventListener('click', function () {
      if (stream) { stop(); return; }
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } }).then(function (s) {
        stream = s; video.srcObject = s; video.hidden = false; video.play(); btn.textContent = 'Tắt camera';
        var det = new BarcodeDetector({ formats: ['qr_code'] });
        timer = setInterval(function () {
          det.detect(video).then(function (r) { if (r.length) { input.value = r[0].rawValue; stop(); input.form.submit(); } }).catch(function () {});
        }, 400);
      }).catch(function () { alert('Không mở được camera. Hãy nhập mã bằng tay.'); });
    });
    function stop() { clearInterval(timer); if (stream) stream.getTracks().forEach(function (t) { t.stop(); }); stream = null; video.hidden = true; btn.textContent = 'Quét QR bằng camera'; }
  }

  var door = H.$('#door-form');
  if (door) {
    door.addEventListener('submit', function (e) {
      e.preventDefault();
      var led = H.$('#led'), msg = H.$('#door-msg');
      H.postJSON('/api/iot/open', { device_key: H.$('#device').value, code: H.$('#door-code').value }).then(function (d) {
        led.className = 'led ' + (d.ok ? 'open' : 'deny'); msg.textContent = d.message;
        setTimeout(function () { led.className = 'led'; }, 4000);
      });
    });
  }
})();
