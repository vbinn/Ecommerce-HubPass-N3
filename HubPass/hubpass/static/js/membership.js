'use strict';

document.querySelectorAll('.hp-tab').forEach((btn) => {
  btn.addEventListener('click', () => {
    const key = btn.dataset.tab;
    document.querySelectorAll('.hp-tab').forEach((tab) => {
      const active = tab === btn;
      tab.classList.toggle('is-active', active);
      tab.setAttribute('aria-selected', String(active));
    });
    document.querySelectorAll('.hp-tab-pane').forEach((pane) => {
      const active = pane.dataset.pane === key;
      pane.classList.toggle('is-active', active);
      pane.hidden = !active;
    });
  });
});
