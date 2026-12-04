// pdfKit.js — shared building blocks for the Schindler-branded PDF reports
// (field visits, Safe Work Plans). PDFs are built in the browser with a locally
// bundled library, so they also work offline, and follow the interface language.

import { store } from './store.js';
import { tr, getLang } from './i18n.js';
import { toast } from './utils.js';

export const RED = [226, 0, 26], INK = [26, 26, 26], MUT = [108, 114, 124], LINE = [222, 224, 229], BAND = [244, 245, 247];
export const GOOD = [27, 140, 84], BAD = [204, 17, 34], WARN = [180, 83, 9];
export const W = 210, H = 297, M = 15, CW = W - 2 * M, TOP = 30, BOTTOM = H - 20;

let _lib = null;
export function loadJsPdf() {
  if (window.jspdf) return Promise.resolve(window.jspdf.jsPDF);
  if (!_lib) {
    _lib = new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = './vendor/jspdf.umd.min.js';
      s.onload = () => resolve(window.jspdf.jsPDF);
      s.onerror = () => { _lib = null; reject(new Error('The PDF library could not be loaded')); };
      document.head.append(s);
    });
  }
  return _lib;
}

// The built-in PDF fonts cover Western European text; map or drop the rest.
const SUBST = { '—': '-', '–': '-', '→': '->', '←': '<-', '≥': '>=', '≤': '<=', '…': '...', '“': '"', '”': '"', '‘': "'", '’': "'", '•': '-', '×': 'x', '−': '-', 'œ': 'oe', 'Œ': 'OE', '„': '"', '‚': "'", '‹': '<', '›': '>', ' ': ' ', ' ': ' ' };
export const clean = (s) => String(s ?? '')
  .replace(/[—–→←≥≤…“”‘’•×−œŒ„‚‹›  ]/g, (c) => SUBST[c])
  .replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF]/g, '')
  .replace(/[ \t]{2,}/g, ' ').trim();
export const T = (s) => clean(tr(s));

export function fmtDay(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return isNaN(d) ? clean(iso) : clean(d.toLocaleDateString(getLang(), { year: 'numeric', month: 'long', day: '2-digit' }));
}

function imageSize(dataURL) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = dataURL;
  });
}

// A report being written: `k.y` is the cursor (mm from the top of the page).
export function createReport(JsPDF) {
  const doc = new JsPDF({ unit: 'mm', format: 'a4' });
  const k = { doc, y: TOP };
  const font = (style = 'normal', size = 9, color = INK) => { doc.setFont('helvetica', style); doc.setFontSize(size); doc.setTextColor(...color); };
  const lines = (text, width) => doc.splitTextToSize(clean(text) || '-', width);
  const need = (h) => { if (k.y + h > BOTTOM) { doc.addPage(); k.y = TOP; return true; } return false; };
  const hr = (yy, color = LINE) => { doc.setDrawColor(...color); doc.setLineWidth(0.2); doc.line(M, yy, W - M, yy); };

  function section(title) {
    need(18);
    k.y += 3;
    doc.setFillColor(...BAND); doc.rect(M, k.y, CW, 7.5, 'F');
    font('bold', 9.5); doc.text(T(title), M + 3, k.y + 5.2);
    k.y += 11.5;
  }

  // label / value pairs in two columns
  function pairs(list) {
    const colW = CW / 2 - 4;
    for (let i = 0; i < list.length; i += 2) {
      const row = [list[i], list[i + 1]].filter(Boolean);
      font('normal', 9.5);
      const wrapped = row.map(([, val]) => lines(val, colW));
      const h = Math.max(...wrapped.map((l) => l.length)) * 4.3 + 6.2;
      need(h);
      row.forEach(([label], j) => {
        const x = M + j * (CW / 2);
        font('normal', 7.2, MUT); doc.text(T(label).toUpperCase(), x, k.y);
        font('normal', 9.5); doc.text(wrapped[j], x, k.y + 4.4);
      });
      k.y += h;
    }
    k.y += 1;
  }

  // generic table with wrapped cells; the header repeats after a page break
  function table(cols, rows) {
    const xs = []; let x = M; for (const c of cols) { xs.push(x); x += c.w; }
    const head = () => {       // labels wrap inside their column (translations can be long)
      font('bold', 7.2, MUT);
      const labels = cols.map((c) => doc.splitTextToSize(T(c.label).toUpperCase(), c.w - 2));
      const rowsN = Math.max(...labels.map((l) => l.length));
      labels.forEach((l, i) => doc.text(l, xs[i], k.y));
      k.y += (rowsN - 1) * 3.1 + 2; hr(k.y); k.y += 4.2;
    };
    need(14); head();
    for (const r of rows) {
      font('normal', 8.4);
      const cells = r.map((val, i) => doc.splitTextToSize(clean(val) || '-', cols[i].w - 2.5));
      const h = Math.max(...cells.map((c) => c.length)) * 3.9 + 2.6;
      if (need(h + 2)) head();
      font('normal', 8.4);
      cells.forEach((c, i) => doc.text(c, xs[i], k.y));
      k.y += h; hr(k.y - 2.2, [236, 237, 240]);
    }
    k.y += 2;
  }

  // "Photos" section from a list of { id, caption } (photo ids in the store)
  async function photoSection(list) {
    const photos = [];
    for (const p of list) {
      const rec = await store.photo(p.id);
      if (!rec || !rec.dataURL) continue;
      const fmt = /^data:image\/png/i.test(rec.dataURL) ? 'PNG' : /^data:image\/jpe?g/i.test(rec.dataURL) ? 'JPEG' : null;
      const size = fmt ? await imageSize(rec.dataURL) : null;
      if (size) photos.push({ ...p, data: rec.dataURL, fmt, size });
    }
    if (!photos.length) return;
    section('Photos');
    const cellW = (CW - 8) / 3, boxH = 42;
    for (let i = 0; i < photos.length; i += 3) {
      need(boxH + 14);
      photos.slice(i, i + 3).forEach((ph, j) => {
        const x = M + j * (cellW + 4);
        const ratio = Math.min(cellW / ph.size.w, boxH / ph.size.h);
        try { doc.addImage(ph.data, ph.fmt, x, k.y, ph.size.w * ratio, ph.size.h * ratio); } catch { /* unreadable image: leave the cell empty */ }
        font('normal', 7, MUT); doc.text(doc.splitTextToSize(clean(ph.caption), cellW).slice(0, 2), x, k.y + boxH + 3.5);
      });
      k.y += boxH + 13;
    }
  }

  // three signature boxes: [[role, name], …]
  function signOff(people) {
    need(40); section('Sign-off');
    const sw = (CW - 12) / 3;
    people.forEach(([role, name], j) => {
      const x = M + j * (sw + 6);
      font('normal', 7.2, MUT); doc.text(T(role).toUpperCase(), x, k.y);
      if (name !== '') { font('normal', 9.5); doc.text(clean(name) || '-', x, k.y + 4.6); }   // '' = left blank to fill in by hand
      doc.setDrawColor(...MUT); doc.setLineWidth(0.2); doc.line(x, k.y + 19, x + sw, k.y + 19);
      font('normal', 7, MUT); doc.text(T('Signature / date'), x, k.y + 22.5);
    });
    k.y += 28;
  }

  // header + footer on every page, document properties; returns { blob, filename, pages }
  function finish({ heading, reportNo, name }) {
    const pages = doc.getNumberOfPages();
    const stamp = clean(new Date().toLocaleString(getLang(), { dateStyle: 'medium', timeStyle: 'short' }));
    for (let i = 1; i <= pages; i++) {
      doc.setPage(i);
      font('bold', 17, RED); doc.text('Schindler', M, 15.5);
      font('bold', 8.5); doc.text(T(heading), W - M, 12, { align: 'right' });
      font('normal', 7.6, MUT); doc.text(`${reportNo}  |  ${stamp}`, W - M, 16.2, { align: 'right' });
      hr(21);
      hr(H - 14);
      font('normal', 7, MUT);
      doc.text(T('Safety & Health Information Tool'), M, H - 9.5);
      doc.text(T('Schindler internal document'), W / 2, H - 9.5, { align: 'center' });
      doc.text(`${T('Page')} ${i} / ${pages}`, W - M, H - 9.5, { align: 'right' });
    }
    doc.setProperties({ title: name, subject: T(heading), author: 'Schindler', creator: 'Safety & Health Information Tool' });
    return { blob: doc.output('blob'), filename: name.replace(/[^\p{L}\p{N}\- ]+/gu, '').replace(/\s+/g, '_') + '.pdf', pages };
  }

  return Object.assign(k, { font, lines, need, hr, section, pairs, table, photoSection, signOff, finish });
}

// Open a report in a new browser tab. Call directly from a click handler: the tab
// is opened first (so pop-up blockers allow it) and filled when the PDF is ready.
export async function openPdfTab(build) {
  const tab = window.open('', '_blank');
  if (tab) {
    tab.document.title = 'PDF';
    tab.document.body.innerHTML = `<p style="font:15px system-ui,sans-serif;padding:32px;color:#444">${tr('Preparing the PDF report…')}</p>`;
  }
  try {
    const { blob, filename } = await build();
    const url = URL.createObjectURL(new File([blob], filename, { type: 'application/pdf' }));
    if (tab) tab.location.href = url;
    else { const a = document.createElement('a'); a.href = url; a.download = filename; a.click(); }
    setTimeout(() => URL.revokeObjectURL(url), 5 * 60 * 1000);
  } catch (err) {
    if (tab) tab.close();
    console.error(err);
    toast('The PDF could not be generated', 'bad');
  }
}
