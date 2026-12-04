// i18n.js — interface language (English source; es / de / fr / it dictionaries).
//
// The app's views are written in English. Rather than threading a t() call
// through every template, a translator walks the rendered DOM: every text node
// and a few attributes are looked up in the active dictionary, and a
// MutationObserver keeps doing so as views re-render. The English original of
// each node is remembered, so the language can be switched live.
//
// What is translated: interface text and fixed content (menus, forms, checklist
// questions). What is not: text typed by users and records loaded from data.

export const LANGS = [
  { id: 'en', label: 'English' },
  { id: 'es', label: 'Español' },
  { id: 'de', label: 'Deutsch' },
  { id: 'fr', label: 'Français' },
  { id: 'it', label: 'Italiano' },
];
const KEY = 'shi_lang';
const ATTRS = ['placeholder', 'title', 'aria-label', 'data-tip'];
const SKIP_TAGS = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'CODE', 'KBD']);

let _lang = 'en';
let _dict = {};
let _pats = [];                 // wildcard entries: [RegExp, translated template]
let _collect = null;            // Set of untranslated keys (extraction mode only)
const textRec = new WeakMap();  // text node -> { src, out }
const attrRec = new WeakMap();  // element   -> { attr: { src, out } }

export const getLang = () => _lang;

function detect() {
  let saved = null;
  try { saved = localStorage.getItem(KEY); } catch { /* storage blocked */ }
  if (saved && LANGS.some((l) => l.id === saved)) return saved;
  const nav = (navigator.language || 'en').slice(0, 2).toLowerCase();
  return LANGS.some((l) => l.id === nav) ? nav : 'en';
}

async function loadDict(lang) {
  if (lang === 'en') return {};
  try {
    const r = await fetch(`./js/i18n/${lang}.json`);
    return r.ok ? await r.json() : {};
  } catch { return {}; }
}

// --- lookup ---------------------------------------------------------------------
const NUM = /\d+(?:[.,]\d+)?/g;

// Dictionary keys may hold "{}" for a piece of free text (a name, a title) and
// "#" for a number: 'User “{}” created.' — compiled once per language.
function compilePatterns() {
  _pats = [];
  for (const k of Object.keys(_dict)) {
    if (!k.includes('{}')) continue;
    const src = k.replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{\}/g, '(.+?)').replace(/#/g, '(\\d+(?:[.,]\\d+)?)');
    try { _pats.push([new RegExp('^' + src + '$', 'su'), _dict[k]]); } catch { /* skip a broken entry */ }
  }
}

// One phrase: exact match, then the same phrase with its numbers abstracted
// ("3 this month" -> "# this month").
function leaf(part, record) {
  if (Object.prototype.hasOwnProperty.call(_dict, part)) return _dict[part];
  const key = part.replace(NUM, '#');
  if (key !== part && Object.prototype.hasOwnProperty.call(_dict, key)) {
    const nums = part.match(NUM); let i = 0;
    return _dict[key].replace(/#/g, () => (i < nums.length ? nums[i++] : '#'));
  }
  for (const [re, tpl] of _pats) {
    const m = re.exec(part);
    if (!m) continue;
    let i = 1;
    // free-text pieces are themselves translated when they are known phrases
    return tpl.replace(/\{\}|#/g, (ph) => { const g = m[i++] ?? ''; return ph === '#' ? g : tr(g); });
  }
  if (record && _collect && /\p{L}{2}/u.test(key)) _collect.add(key);
  return null;
}
// "Label: value" falls back to translating the label alone.
function phrase(part) {
  const hit = leaf(part, false);
  if (hit != null) return hit;
  const i = part.indexOf(': ');
  if (i > 0) {
    const head = leaf(part.slice(0, i), true);
    const tail = leaf(part.slice(i + 2), false);
    if (head != null || tail != null) return (head ?? part.slice(0, i)) + ': ' + (tail ?? part.slice(i + 2));
    return null;
  }
  leaf(part, true); // record the miss
  return null;
}

// Translate a string; returns it unchanged when there is no translation.
export function tr(s) {
  if (s == null) return s;
  const str = String(s);
  if (_lang === 'en' && !_collect) return str;
  const lead = /^[^\p{L}\p{N}("'“]*/u.exec(str)[0];
  const rest = str.slice(lead.length);
  const trail = /[\s→↗]*$/u.exec(rest)[0];
  const core = rest.slice(0, rest.length - trail.length);
  if (!core) return str;
  let out = leaf(core, false);
  if (out == null && core.includes(' · ')) {
    let any = false;
    out = core.split(' · ').map((p) => { const t = phrase(p); if (t != null) any = true; return t ?? p; }).join(' · ');
    if (!any) out = null;
  } else if (out == null) out = phrase(core);
  return out == null || _lang === 'en' ? str : lead + out + trail;
}

// --- DOM translation -------------------------------------------------------------
function skip(node) {
  const el = node.nodeType === 1 ? node : node.parentElement;
  if (!el) return true;
  if (SKIP_TAGS.has(el.tagName)) return true;
  return !!(el.closest && el.closest('[data-no-i18n]'));
}

function trText(n) {
  const cur = n.nodeValue;
  if (!cur || !/\p{L}/u.test(cur) || skip(n)) return;
  let rec = textRec.get(n);
  if (!rec || cur !== rec.out) rec = { src: cur, out: cur };   // new, or rewritten by the app
  const out = tr(rec.src);
  rec.out = out; textRec.set(n, rec);
  if (cur === out) return;
  const p = n.parentElement;
  // An <option> without a value attribute takes its value from its text: pin the
  // English value first so stored data never changes with the display language.
  if (p && p.tagName === 'OPTION' && !p.hasAttribute('value')) p.setAttribute('value', p.value);
  n.nodeValue = out;
}

function trAttrs(el) {
  if (skip(el)) return;
  for (const a of ATTRS) {
    if (!el.hasAttribute(a)) continue;
    const cur = el.getAttribute(a);
    if (!cur) continue;
    const map = attrRec.get(el) || {};
    let rec = map[a];
    if (!rec || cur !== rec.out) rec = { src: cur, out: cur };
    const out = tr(rec.src);
    rec.out = out; map[a] = rec; attrRec.set(el, map);
    if (cur !== out) el.setAttribute(a, out);
  }
}

function walk(root) {
  if (root.nodeType === 3) { trText(root); return; }
  if (root.nodeType !== 1) return;
  trAttrs(root);
  root.querySelectorAll('[placeholder],[title],[aria-label],[data-tip]').forEach(trAttrs);
  const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = w.nextNode(); n; n = w.nextNode()) trText(n);
}

let _observer = null;
function observe() {
  if (_observer) return;
  _observer = new MutationObserver((records) => {
    for (const r of records) {
      if (r.type === 'childList') r.addedNodes.forEach(walk);
      else if (r.type === 'characterData') trText(r.target);
      else if (r.type === 'attributes') trAttrs(r.target);
    }
  });
  _observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ATTRS });
}

// --- public API --------------------------------------------------------------------
export async function initI18n() {
  try { if (localStorage.getItem('shi_i18n_collect') === '1') { _collect = new Set(); window.__i18nMisses = () => [..._collect]; } } catch { /* ignore */ }
  _lang = detect();
  _dict = await loadDict(_lang);
  compilePatterns();
  document.documentElement.lang = _lang;
  observe();
  walk(document.body);
}

export async function setLang(lang) {
  if (!LANGS.some((l) => l.id === lang)) return;
  _dict = await loadDict(lang);
  compilePatterns();
  _lang = lang;
  try { localStorage.setItem(KEY, lang); } catch { /* storage blocked */ }
  document.documentElement.lang = lang;
  walk(document.body);     // every node re-translates from its remembered English source
}
