/* Thu nhỏ và nén từng ảnh thành JPEG trên trình duyệt, rồi tải lên lần lượt. */
(function () {
  var input = document.querySelector('[data-upload]');
  if (!input) return;
  var status = document.querySelector('[data-upload-status]');
  var MAX_SIDE = 1280, MAX_CHARS = 500000;

  function compress(file) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onerror = reject;
      reader.onload = function () {
        var img = new Image();
        img.onerror = reject;
        img.onload = function () {
          var scale = Math.min(1, MAX_SIDE / Math.max(img.width, img.height));
          var canvas = document.createElement('canvas');
          canvas.width = Math.round(img.width * scale);
          canvas.height = Math.round(img.height * scale);
          var g = canvas.getContext('2d');
          g.fillStyle = '#fff';
          g.fillRect(0, 0, canvas.width, canvas.height);
          g.drawImage(img, 0, 0, canvas.width, canvas.height);
          var q = 0.85, data = canvas.toDataURL('image/jpeg', q);
          while (data.length > MAX_CHARS && q > 0.4) { q -= 0.1; data = canvas.toDataURL('image/jpeg', q); }
          if (data.length > MAX_CHARS) reject(); else resolve(data);
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function send(data) {
    var body = new URLSearchParams({ csrf_token: input.dataset.token, image: data });
    // redirect 'manual': để thông báo của server hiện ra khi trang tải lại
    return fetch(input.dataset.upload, { method: 'POST', body: body, redirect: 'manual' })
      .then(function (r) { if (r.type !== 'opaqueredirect') throw new Error(); });
  }

  input.addEventListener('change', function () {
    var files = Array.prototype.slice.call(input.files);
    if (!files.length) return;
    input.disabled = true;
    files.reduce(function (chain, file, i) {
      return chain.then(function () {
        status.textContent = 'Đang tải ảnh ' + (i + 1) + '/' + files.length + '…';
        return compress(file).then(send);
      });
    }, Promise.resolve())
      .then(function () { location.reload(); })
      .catch(function () { status.textContent = 'Có ảnh không tải được. Hãy tải lại trang và thử lại.'; input.disabled = false; });
  });
})();
