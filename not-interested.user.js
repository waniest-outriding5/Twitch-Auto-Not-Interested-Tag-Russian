// ==UserScript==
// @name         Twitch Auto Not Interested (Tag: Русский)
// @match        https://www.twitch.tv/*
// @grant        none
// @run-at       document-idle
// @namespace    https://github.com/USER/REPO
// @version      1.0.2
// @description  Натискає «Нецікаво» для стрімів із тегом «Русский» у каталозі Twitch
// @updateURL    https://raw.githubusercontent.com/waniest-outriding5/Twitch-Auto-Not-Interested-Tag-Russian/main/not-interested.user.js
// @downloadURL  https://raw.githubusercontent.com/waniest-outriding5/Twitch-Auto-Not-Interested-Tag-Russian/main/not-interested.user.js
// ==/UserScript==

(function () {
  'use strict';

  const TARGET_TAGS = new Set(['русский', 'russian', 'ru', 'ру']);
  const NI_TEXT = ['нецікаво', 'не цікавить', 'not interested', 'не интересует'];
  const ALERT = 'Обережно, на екрані русня, проводжу усунення';

  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const norm = s => (s || '').trim().toLowerCase();
  const done = new Set();
  let running = false;
  let enabled = localStorage.getItem('tni') !== 'off';
  let clicked = 0;
  let failed = 0;

  const panel = document.createElement('button');
  Object.assign(panel.style, {
    position: 'fixed', bottom: '20px', left: '20px', zIndex: 99999,
    maxWidth: '320px', padding: '10px 15px', background: '#000000',
    color: '#fff', border: 0, borderRadius: '6px', cursor: 'pointer',
    fontWeight: 'bold', textAlign: 'left', whiteSpace: 'pre-line',
    opacity: '0.75'
  });
  document.body.appendChild(panel);

  function show(message) {
    panel.textContent =
      `Фільтр: ${enabled ? 'ON' : 'OFF'}\n${message}\nКліків: ${clicked}, невдач: ${failed}`;
    console.log('[TNI]', message);
  }

  async function waitFor(fn, timeout = 500) {
    const t0 = Date.now();
    while (Date.now() - t0 < timeout) {
      const r = fn();
      if (r) return r;
      await sleep(30);
    }
    return null;
  }

  const channelOf = card => card
    .querySelector('a[data-a-target="preview-card-channel-link"]')
    ?.getAttribute('href');

  const hasTag = card =>
    [...card.querySelectorAll('.tw-tag')].some(t =>
      [t.getAttribute('data-a-target'), t.textContent]
        .some(v => TARGET_TAGS.has(norm(v))));

  const menuBtn = card =>
    card.querySelector('button[aria-label="Показати більше параметрів для цього каналу"]') ||
    card.querySelector('.feedback-card button[aria-expanded]') ||
    card.querySelector('button[aria-haspopup]');

  const findNI = () => {
    const leaf = [...document.querySelectorAll('body *')].find(el =>
      !el.children.length && NI_TEXT.includes(norm(el.textContent)) &&
      el.getClientRects().length);
    return leaf ? (leaf.closest('button, a, [role="menuitem"]') || leaf) : null;
  };

  async function run() {
    if (running || !enabled) return;
    if (!location.pathname.startsWith('/directory')) {
      show('Чекаю: це не сторінка каталогу');
      return;
    }
    running = true;
    try {
      const cards = [...document.querySelectorAll('article')];
      const targets = cards.filter(c =>
        channelOf(c) && !done.has(channelOf(c)) && hasTag(c));

      if (!targets.length) {
        show(`Карток: ${cards.length}, нових цілей немає`);
        return;
      }

      for (const card of targets) {
        if (!enabled) break;
        if (!card.isConnected) continue;
        const ch = channelOf(card);
        done.add(ch);
        show(`${ALERT}: ${ch}`);

        card.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
        const btn = await waitFor(() => menuBtn(card), 1000);
        if (!btn) { failed++; show(`Немає кнопки меню: ${ch}`); continue; }

        btn.click();
        const item = await waitFor(findNI);
        if (!item) { failed++; btn.click(); show(`Немає «Нецікаво»: ${ch}`); continue; }

        item.click();
        clicked++;
        const changed = await waitFor(() => !card.isConnected || !hasTag(card), 3000);
        show(changed ? `Усунено: ${ch}` : `Клік без видимої зміни: ${ch}`);
        await sleep(300);
      }
    } finally {
      running = false;
    }
  }

  panel.onclick = () => {
    enabled = !enabled;
    localStorage.setItem('tni', enabled ? 'on' : 'off');
    show(enabled ? 'Увімкнено' : 'Вимкнено');
  };

  show('Скрипт запущено');
  setInterval(run, 1500);
})();
