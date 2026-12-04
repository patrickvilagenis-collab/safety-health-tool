// mobile.js — what makes the tool behave like an app on a phone:
//   • a five-slot tab bar (Overview · Visits · New · Risk · More) with bottom sheets
//   • list tables shown as cards, long lists loaded in pages
// Desktop layout is untouched: everything here is gated by the phone breakpoint
// in CSS, and the JS only adds attributes/classes that the phone styles read.

import { icons } from './icons.js';

const MQ = window.matchMedia('(max-width: 760px)');
export const isPhone = () => MQ.matches;

const PRIMARY = ['#/dashboard', '#/visits', '#/risk'];
const SHORT = { '#/dashboard': 'Overview', '#/visits': 'Visits', '#/risk': 'Risk' };
const PLUS = '<svg class="ic" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><line x1="12" y1="5" x2="12" y2="19"/><line x1="5" y1="12" x2="19" y2="12"/></svg>';
const DOTS = '<svg class="ic" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.9"/><circle cx="12" cy="12" r="1.9"/><circle cx="19" cy="12" r="1.9"/></svg>';

// --- bottom sheet ------------------------------------------------------------------
let _closeSheet = null;
export function openSheet({ title, body }) {
  if (_closeSheet) _closeSheet();
  const wrap = document.createElement('div');
  wrap.className = 'sheet-backdrop';
  wrap.innerHTML = `
    <div class="sheet" role="dialog" aria-modal="true">
      <div class="sheet-grip" aria-hidden="true"></div>
      <div class="sheet-head"><h3>${title}</h3><button class="sheet-x" data-close aria-label="Close">×</button></div>
      <div class="sheet-body">${body}</div>
    </div>`;
  document.body.append(wrap);
  document.body.classList.add('sheet-open');
  requestAnimationFrame(() => wrap.classList.add('show'));
  const onKey = (e) => { if (e.key === 'Escape') close(); };
  function close() {
    if (_closeSheet !== close) return;
    _closeSheet = null;
    document.removeEventListener('keydown', onKey);
    window.removeEventListener('hashchange', close);
    document.body.classList.remove('sheet-open');
    wrap.classList.remove('show');
    setTimeout(() => wrap.remove(), 220);
  }
  wrap.addEventListener('click', (e) => {
    if (e.target === wrap || e.target.closest('[data-close]') || e.target.closest('a[href]')) close();
  });
  document.addEventListener('keydown', onKey);
  window.addEventListener('hashchange', close);
  _closeSheet = close;
  return close;
}

// --- tab bar -----------------------------------------------------------------------
export function tabbarHTML(nav) {
  const tab = (h) => { const it = nav.find(([x]) => x === h); return `<a href="${h}" data-nav="${h}"><span>${it[1]}</span><small>${SHORT[h] || it[2]}</small></a>`; };
  return `
    ${tab('#/dashboard')}${tab('#/visits')}
    <button type="button" class="tab-new" id="tabNew" aria-label="New">${PLUS}</button>
    ${tab('#/risk')}
    <button type="button" class="tab-more" id="tabMore"><span>${DOTS}</span><small>More</small></button>`;
}

export function initTabbar(navGroups) {
  const bar = document.querySelector('.tabbar');
  if (!bar) return;
  bar.querySelector('#tabNew').addEventListener('click', () => openSheet({
    title: 'New',
    body: `<div class="sheet-list">
      ${[
        ['#/new', icons.visits, 'New field visit', 'SAFE, Safety Inspection, Mini OLE, JHA'],
        ['#/risk/new', icons.risk, 'New risk analysis', 'Describe a job and attach a photo of the work area to get a Safe Work Plan.'],
        ['#/accidents/new', icons.accidents, 'New accident report', 'Energy-based incident classification, investigation (RCA) and corrective actions.'],
        ['#/oles/new', icons.ole, 'New OLE', 'Learn how work is really done'],
      ].map(([h, ic, label, sub]) => `<a class="sheet-row" href="${h}"><span class="sr-ic">${ic}</span><span class="sr-tx"><b>${label}</b><small>${sub}</small></span><span class="sr-go" aria-hidden="true">›</span></a>`).join('')}
    </div>`,
  }));
  bar.querySelector('#tabMore').addEventListener('click', () => {
    const cur = '#/' + ((location.hash || '#/dashboard').split('/')[1] || 'dashboard');
    const rest = navGroups.flatMap(([, items]) => items).filter(([h]) => !PRIMARY.includes(h));
    openSheet({
      title: 'More',
      body: `<div class="sheet-tiles">${rest.map(([h, ic, l]) =>
        `<a class="sheet-tile ${h === cur ? 'active' : ''}" href="${h}"><span class="st-ic">${ic}</span><span>${l}</span></a>`).join('')}</div>`,
    });
  });
}

// Highlight "More" when the current section lives behind it.
export function markTabbar(base) {
  const more = document.getElementById('tabMore');
  if (more) more.classList.toggle('active', !PRIMARY.includes(base));
}

// --- tables as cards -----------------------------------------------------------------
// Each cell gets its column title as data-label (read by the phone styles) and a
// role class: c-main (the title), c-badge (a status chip), c-act (row buttons),
// c-wide (long text), c-skip (nothing to show).
const PAGE = 20;
const BADGE = '.status, .atype, .pill, .rk-lvl, .rk-verdict-pill';

function enhanceTable(t) {
  const heads = [...t.querySelectorAll('thead th')].map((th) => th.textContent.trim());
  const body = t.tBodies[0];
  if (!heads.length || !body) return;
  const rows = [...body.rows].filter((r) => r.cells.length === heads.length);
  for (const r of rows) {
    [...r.cells].forEach((td, i) => { if (td.dataset.label !== heads[i]) td.dataset.label = heads[i]; });
    if (r.dataset.m) continue;
    r.dataset.m = '1';
    let main = false;
    [...r.cells].forEach((td, i) => {
      const text = td.textContent.trim();
      const first = td.firstElementChild;
      if (!heads[i]) td.classList.add(td.querySelector('button, a, select, input') ? 'c-act' : 'c-skip');
      else if (!main && first && first.tagName === 'B') { td.classList.add('c-main'); main = true; }
      else if (!text || text === '—') td.classList.add('c-skip');
      else if (!main && first && first.matches(BADGE) && td.children.length === 1 && first.textContent.trim() === text) td.classList.add('c-badge');
      else if (text.length > 44) td.classList.add('c-wide');
    });
  }
  // paging on phones: long lists open with the first page only
  const limit = Number(t.dataset.mLimit) || PAGE;
  const phone = isPhone();
  rows.forEach((r, i) => r.classList.toggle('m-hidden', phone && i >= limit));
  const host = t.closest('.table-wrap') || t;
  let more = host.nextElementSibling && host.nextElementSibling.classList.contains('m-more') ? host.nextElementSibling : null;
  const left = rows.length - limit;
  if (phone && left > 0) {
    if (!more) {
      more = document.createElement('button');
      more.type = 'button'; more.className = 'btn m-more';
      more.addEventListener('click', () => { t.dataset.mLimit = String((Number(t.dataset.mLimit) || PAGE) + PAGE); enhanceTable(t); });
      host.after(more);
    }
    const label = `Show ${Math.min(PAGE, left)} more`;
    if (more.dataset.src !== label) { more.dataset.src = label; more.textContent = label; }
  } else if (more) more.remove();
}

export function initTables() {
  let queued = false;
  const run = () => { queued = false; document.querySelectorAll('#view table.table').forEach(enhanceTable); };
  const schedule = () => { if (!queued) { queued = true; requestAnimationFrame(run); } };
  new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true, characterData: true });
  MQ.addEventListener('change', schedule);
  schedule();
}
