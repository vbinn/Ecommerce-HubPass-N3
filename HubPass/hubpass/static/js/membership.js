'use strict';

document.querySelectorAll('.hp-dk-tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    const key = tab.dataset.dkTab;
    document.querySelectorAll('.hp-dk-tab').forEach((button) => button.classList.toggle('is-active', button === tab));
    document.querySelectorAll('.hp-dk-pane').forEach((pane) => pane.classList.toggle('is-active', pane.dataset.dkPane === key));
  });
});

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
