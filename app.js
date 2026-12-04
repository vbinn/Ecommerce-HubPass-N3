const cards = document.querySelectorAll('[data-product]');
const products = Array.from(cards, (card) => ({
  id: card.dataset.product,
  name: card.querySelector('h3').textContent,
  people: Number(card.dataset.people),
  drink: card.dataset.drink,
  use: card.dataset.use,
  price: Number(card.dataset.price),
}));

const find = (id) => document.getElementById(id);
const currency = new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' });
const money = (amount) => currency.format(amount);
const selected = new Set();
const storageKey = 'hubpass-cart';
const maxQuantity = 99;

function loadCart() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    return new Map(products.flatMap(({ id }) => {
      const quantity = saved?.[id];
      return Number.isInteger(quantity) && quantity > 0
        ? [[id, Math.min(quantity, maxQuantity)]]
        : [];
    }));
  } catch {
    return new Map();
  }
}

const cart = loadCart();
const dialog = find('cart-dialog');
const dateInput = find('visit-date');

function saveCart() {
  try {
    localStorage.setItem(storageKey, JSON.stringify(Object.fromEntries(cart)));
  } catch {
    // The cart remains available for the current page when storage is restricted.
  }
}

for (const filter of document.querySelectorAll('[data-filter]')) {
  filter.addEventListener('click', () => {
    for (const button of document.querySelectorAll('[data-filter]')) {
      button.setAttribute('aria-pressed', String(button === filter));
    }
    for (const card of cards) {
      card.hidden = filter.dataset.filter !== 'all' && filter.dataset.filter !== card.dataset.people;
    }
  });
}

function renderComparison() {
  const visible = selected.size < 2 ? products : products.filter(({ id }) => selected.has(id));
  const rows = [
    ['Giá combo', (product) => money(product.price)],
    ['Số chỗ ngồi chung', (product) => product.people],
    ['Đồ uống', (product) => product.drink],
    ['Thời gian sử dụng', () => 'Trong ngày, tùy sức chứa'],
    ['Phù hợp với', (product) => product.use],
  ];
  const status = selected.size === 1 ? 'Đã chọn 1 combo. Chọn thêm một combo để lọc bảng.' : '';
  find('compare-status').textContent = selected.size >= 2 ? `Đang so sánh ${selected.size} combo.` : status;
  find('compare-table').innerHTML = `
    <table>
      <thead><tr><th scope="col">Tiêu chí</th>${visible.map(({ name }) => `<th scope="col">${name}</th>`).join('')}</tr></thead>
      <tbody>${rows.map(([label, value]) => `
        <tr><th scope="row">${label}</th>${visible.map((product) => `<td>${value(product)}</td>`).join('')}</tr>
      `).join('')}</tbody>
    </table>
  `;
}

find('product-list').addEventListener('change', ({ target }) => {
  if (!target.matches('input[type="checkbox"]')) return;
  if (target.checked) selected.add(target.value);
  else selected.delete(target.value);
  renderComparison();
});

let notificationTimer;
function notify(message) {
  find('notification').textContent = message;
  clearTimeout(notificationTimer);
  notificationTimer = setTimeout(() => { find('notification').textContent = ''; }, 3500);
}

function renderCart() {
  let total = 0;
  let count = 0;
  const rows = products.flatMap((product) => {
    const quantity = cart.get(product.id);
    if (!quantity) return [];
    total += quantity * product.price;
    count += quantity;
    return `
      <div class="cart-row">
        <div><strong>${product.name}</strong><p>${money(quantity * product.price)}</p></div>
        <div class="quantity">
          <button type="button" class="button outline" data-id="${product.id}" data-change="-1" aria-label="Giảm ${product.name}">−</button>
          <span>${quantity}</span>
          <button type="button" class="button outline" data-id="${product.id}" data-change="1" aria-label="Tăng ${product.name}" ${quantity === maxQuantity ? 'disabled' : ''}>+</button>
          <button type="button" class="button outline" data-id="${product.id}" data-change="remove" aria-label="Xóa ${product.name}">Xóa</button>
        </div>
      </div>
    `;
  });
  find('cart-items').innerHTML = rows.join('') || '<p>Giỏ hàng đang trống.</p>';
  find('cart-count').textContent = count;
  find('cart-total').textContent = money(total);
  find('order-form').hidden = count === 0;
}

function updateQuantity(id, quantity) {
  if (quantity > 0) cart.set(id, Math.min(quantity, maxQuantity));
  else cart.delete(id);
  find('order-result').hidden = true;
  saveCart();
  renderCart();
}

find('product-list').addEventListener('click', ({ target }) => {
  const button = target.closest('[data-add]');
  if (!button) return;
  const product = products.find(({ id }) => id === button.dataset.add);
  const quantity = cart.get(product.id) ?? 0;
  if (quantity === maxQuantity) {
    notify(`Giỏ hàng đã có tối đa ${maxQuantity} combo ${product.name}.`);
    return;
  }
  updateQuantity(product.id, quantity + 1);
  notify(`Đã thêm ${product.name} vào giỏ hàng.`);
});

function updateMinimumDate() {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  dateInput.min = `${today.getFullYear()}-${month}-${day}`;
}

find('open-cart').addEventListener('click', () => {
  updateMinimumDate();
  if (!dateInput.value || dateInput.value < dateInput.min) dateInput.value = dateInput.min;
  dialog.showModal();
});

find('cart-items').addEventListener('click', ({ target }) => {
  const button = target.closest('[data-change]');
  if (!button) return;
  const { id, change } = button.dataset;
  updateQuantity(id, change === 'remove' ? 0 : cart.get(id) + Number(change));
  const controls = Array.from(find('cart-items').querySelectorAll('button:not(:disabled)'));
  const replacement = controls.find((control) => control.dataset.id === id && control.dataset.change === change)
    ?? controls.find((control) => control.dataset.id === id)
    ?? controls[0];
  (replacement ?? dialog.querySelector('.close')).focus();
});

find('order-form').addEventListener('submit', (event) => {
  event.preventDefault();
  updateMinimumDate();
  if (!cart.size || !dateInput.reportValidity()) return;
  const date = new Intl.DateTimeFormat('vi-VN').format(new Date(`${dateInput.value}T12:00:00`));
  const total = find('cart-total').textContent;
  cart.clear();
  saveCart();
  renderCart();
  const result = find('order-result');
  result.hidden = false;
  result.textContent = `Đã tạo đơn demo cho ngày ${date}, tổng cộng ${total}.`;
  dialog.querySelector('.close').focus();
});

find('product-list').addEventListener('error', ({ target }) => {
  if (target.matches('.card-photo img')) target.hidden = true;
}, true);

renderComparison();
find('compare-table').hidden = false;
renderCart();
