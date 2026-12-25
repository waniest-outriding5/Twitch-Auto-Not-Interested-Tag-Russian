// ==UserScript==
// @name         Twitch Auto Not Interested (Tag: Русский)
// @match        https://www.twitch.tv/*
// @grant        none
// @run-at       document-idle
// @namespace    https://github.com/waniest-outriding5/Twitch-Auto-Not-Interested-Tag-Russian
// @version      1.1.3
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
  
    const panel = document.createElement('div');
    Object.assign(panel.style, {
      position: 'fixed', top: '20px', left: '100px', zIndex: 99999,
      padding: '10px 15px', background: '#000000', color: '#fff',
      borderRadius: '6px', cursor: 'move', fontWeight: 'bold',
      whiteSpace: 'nowrap', opacity: '0.75'
    });
    document.body.appendChild(panel);
  
    const toggle = document.createElement('button');
    toggle.type = 'button';
    Object.assign(toggle.style, {
      marginRight: '10px', padding: '4px 10px', background: '#9146ff',
      color: '#fff', border: 0, borderRadius: '4px', cursor: 'pointer',
      fontWeight: 'bold'
    });
    const status = document.createElement('span');
    panel.append(toggle, status);
  
  
    const setPos = (x, y) => {
      panel.style.left = `clamp(0px, ${x}%, calc(100% - ${panel.offsetWidth}px))`;
      panel.style.top = `clamp(0px, ${y}%, calc(100% - ${panel.offsetHeight}px))`;
      panel.style.right = panel.style.bottom = 'auto';
    };
  
    const saved = JSON.parse(localStorage.getItem('tni-pos') || 'null');
    if (saved) requestAnimationFrame(() => setPos(saved.x, saved.y));
  
    let drag = null;
    let moved = false;
  
    panel.style.touchAction = 'none';
    panel.addEventListener('pointerdown', e => {
      if (e.target === toggle) return;
      const r = panel.getBoundingClientRect();
      drag = { dx: e.clientX - r.left, dy: e.clientY - r.top, sx: e.clientX, sy: e.clientY };
      moved = false;
      panel.setPointerCapture(e.pointerId);
    });
    panel.addEventListener('pointermove', e => {
      if (!drag) return;
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) > 5) moved = true;
      if (!moved) return;
      const x = (e.clientX - drag.dx) / window.innerWidth * 100;
      const y = (e.clientY - drag.dy) / window.innerHeight * 100;
      setPos(x, y);
      localStorage.setItem('tni-pos', JSON.stringify({ x, y }));
    });
    panel.addEventListener('pointerup', () => { drag = null; });
    panel.addEventListener('pointercancel', () => { drag = null; });
  
  
  
    const onDirectory = () => /^\/($|directory(\/|$))/.test(location.pathname);
    const syncPanel = () => {
      panel.style.display = onDirectory() ? '' : 'none';
    };
    syncPanel();
  
    function show(message) {
      toggle.textContent = enabled ? '⏸ Стоп' : '▶ Старт';
      status.textContent = `Помилок: ${failed}`;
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
  
    function keepScroll(card) {
      const boxes = [];
      for (let el = card.parentElement; el; el = el.parentElement) {
        if (el.scrollTop > 0) boxes.push([el, el.scrollTop]);
      }

      let userUntil = 0;
      const mark = () => { userUntil = Date.now() + 300; };
      const inputs = ['wheel', 'touchmove', 'keydown', 'pointerdown'];
      const onScroll = () => {
        const byUser = Date.now() < userUntil;
        for (const box of boxes) {
          const [el, y] = box;
          if (byUser) box[1] = el.scrollTop;
          else if (el.scrollTop !== y) el.scrollTop = y;
        }
      };

      inputs.forEach(t => window.addEventListener(t, mark, true));
      document.addEventListener('scroll', onScroll, true);

      return () => {
        inputs.forEach(t => window.removeEventListener(t, mark, true));
        document.removeEventListener('scroll', onScroll, true);
      };
    }

    async function run() {
      syncPanel();
      if (!onDirectory() || running || !enabled) return;
      running = true;
      let release = () => {};
      try {
        const cards = [...document.querySelectorAll('article')];
        const targets = cards.filter(c =>
          channelOf(c) && !done.has(channelOf(c)) && hasTag(c));
  
        if (!targets.length) {
          show(`Карток: ${cards.length}, нових цілей немає`);
          return;
        }

        release = keepScroll(targets[0]);

        for (const card of targets) {
          if (!enabled || !onDirectory()) break;
          if (!card.isConnected) continue;
          const ch = channelOf(card);
          done.add(ch);
          show(`${ALERT}: ${ch}`);
  
          card.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
          const btn = await waitFor(() => menuBtn(card), 1000);
          if (!btn) { failed++; show(`Немає кнопки меню: ${ch}`); continue; }
  
          btn.click();
          const item = await waitFor(findNI, 2000);
          if (!item) {
            failed++;
            console.log('[TNI] кнопка:', btn.outerHTML);
            console.log('[TNI] меню:', [...document.querySelectorAll('[role="menu"], [role="dialog"], .tw-balloon')]
              .map(m => m.innerText).join(' | '));
            btn.click();
            show(`Немає «Нецікаво»: ${ch}`);
            continue;
          }
  
          item.click();
          clicked++;
          const changed = await waitFor(() => !card.isConnected || !hasTag(card), 3000);
          show(changed ? `Усунено: ${ch}` : `Клік без видимої зміни: ${ch}`);
          await sleep(300);
        }
      } finally {
        release();
        running = false;
      }
    }
  
    toggle.onclick = () => {
      enabled = !enabled;
      localStorage.setItem('tni', enabled ? 'on' : 'off');
      show(enabled ? 'Увімкнено' : 'Вимкнено');
    };
  
    show('Скрипт запущено');
    setInterval(run, 1500);
  })();
