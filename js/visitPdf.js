// visitPdf.js — the complete field visit as a Schindler-branded PDF report.
// Works for every visit type (SAFE, Safety Inspection, Mini OLE, JHA). The PDF is
// built in the browser with a locally bundled library, so it also works offline,
// and is written in the interface language.

import { store, visitScore } from './store.js';
import { getTemplate, ANSWERS, ENERGY_TYPES, DANGER_ZONES, CONTROL_HIERARCHY, CONTROL_CONDITION } from './checklists.js';
import { tr, getLang } from './i18n.js';
import { toast } from './utils.js';

const RED = [226, 0, 26], INK = [26, 26, 26], MUT = [108, 114, 124], LINE = [222, 224, 229], BAND = [244, 245, 247];
const GOOD = [27, 140, 84], BAD = [204, 17, 34], WARN = [180, 83, 9];
const W = 210, H = 297, M = 15, CW = W - 2 * M, TOP = 30, BOTTOM = H - 20;

let _lib = null;
function loadJsPdf() {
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
const SUBST = { '—': '-', '–': '-', '→': '->', '←': '<-', '≥': '>=', '≤': '<=', '…': '...', '“': '"', '”': '"', '‘': "'", '’': "'", '•': '-', '×': 'x', 'œ': 'oe', 'Œ': 'OE', '„': '"', '‚': "'", '‹': '<', '›': '>', '\u202f': ' ', '\u2009': ' ', '≤': '<=' };
const clean = (s) => String(s ?? '')
  .replace(/[—–→←≥≤…“”‘’•׌„‚‹›\u202f\u2009]/g, (c) => SUBST[c])
  .replace(/[^\x09\x0A\x20-\x7E\xA0-\xFF]/g, '')
  .replace(/[ \t]{2,}/g, ' ').trim();
const T = (s) => clean(tr(s));

function fmtDay(iso) {
  if (!iso) return '-';
  const d = new Date(iso);
  return isNaN(d) ? clean(iso) : clean(d.toLocaleDateString(getLang(), { year: 'numeric', month: 'long', day: '2-digit' }));
}
const labelOf = (list, id) => { const x = list.find((e) => e.id === id); return x ? T(x.label) : clean(id || '-'); };

function imageSize(dataURL) {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => resolve({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => resolve(null);
    img.src = dataURL;
  });
}

export async function buildVisitPdf(visitId) {
  const [JsPDF, v, allActions] = await Promise.all([loadJsPdf(), store.visit(visitId), store.actions()]);
  if (!v) throw new Error('Visit not found');
  const t = getTemplate(v.templateId) || { sections: [], name: v.templateName };
  const g = v.general || {};
  const score = visitScore(v);
  const actions = allActions.filter((a) => a.visitId === v.id);
  const reportNo = 'FV-' + String(g.date || v.createdAt || '').slice(0, 10).replace(/-/g, '') + '-' + String(v.id).slice(-5).toUpperCase();

  const doc = new JsPDF({ unit: 'mm', format: 'a4' });
  let y = TOP;
  const font = (style = 'normal', size = 9, color = INK) => { doc.setFont('helvetica', style); doc.setFontSize(size); doc.setTextColor(...color); };
  const lines = (text, width) => doc.splitTextToSize(clean(text) || '-', width);
  const need = (h) => { if (y + h > BOTTOM) { doc.addPage(); y = TOP; return true; } return false; };
  const hr = (yy, color = LINE) => { doc.setDrawColor(...color); doc.setLineWidth(0.2); doc.line(M, yy, W - M, yy); };

  function section(title) {
    need(18);
    y += 3;
    doc.setFillColor(...BAND); doc.rect(M, y, CW, 7.5, 'F');
    font('bold', 9.5); doc.text(T(title), M + 3, y + 5.2);
    y += 11.5;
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
      row.forEach(([label], k) => {
        const x = M + k * (CW / 2);
        font('normal', 7.2, MUT); doc.text(T(label).toUpperCase(), x, y);
        font('normal', 9.5); doc.text(wrapped[k], x, y + 4.4);
      });
      y += h;
    }
    y += 1;
  }

  // generic table with wrapped cells; the header repeats after a page break
  function table(cols, rows) {
    const xs = []; let x = M; for (const c of cols) { xs.push(x); x += c.w; }
    const head = () => {       // labels wrap inside their column (translations can be long)
      font('bold', 7.2, MUT);
      const labels = cols.map((c) => doc.splitTextToSize(T(c.label).toUpperCase(), c.w - 2));
      const rowsN = Math.max(...labels.map((l) => l.length));
      labels.forEach((l, i) => doc.text(l, xs[i], y));
      y += (rowsN - 1) * 3.1 + 2; hr(y); y += 4.2;
    };
    need(14); head();
    for (const r of rows) {
      font('normal', 8.4);
      const cells = r.map((val, i) => doc.splitTextToSize(clean(val) || '-', cols[i].w - 2.5));
      const h = Math.max(...cells.map((c) => c.length)) * 3.9 + 2.6;
      if (need(h + 2)) head();
      font('normal', 8.4);
      cells.forEach((c, i) => doc.text(c, xs[i], y));
      y += h; hr(y - 2.2, [236, 237, 240]);
    }
    y += 2;
  }

  // ---------------- title block ----------------
  font('bold', 16); const title = lines(tr(t.name || v.templateName), CW - 46); doc.text(title, M, y + 2);
  // score box
  const bx = W - M - 38;
  doc.setDrawColor(...LINE); doc.setLineWidth(0.3); doc.roundedRect(bx, y - 5, 38, 19, 2, 2, 'S');
  const sc = score.score;
  font('bold', 17, sc == null ? MUT : sc >= 90 ? GOOD : sc >= 75 ? WARN : BAD);
  doc.text(sc == null ? '-' : sc + '%', bx + 19, y + 4, { align: 'center' });
  font('normal', 7, MUT); doc.text(T('Compliance').toUpperCase(), bx + 19, y + 9.5, { align: 'center' });
  y += title.length * 6.4 + 1;
  font('normal', 9, MUT);
  doc.text(`${T('Report no.')} ${reportNo}   |   ${T(v.status === 'draft' ? 'Draft' : 'Submitted')}   |   ${fmtDay(g.date || v.createdAt)}`, M, y + 1);
  y += 9;

  // ---------------- general / technical ----------------
  section('General data');
  pairs([
    ['Observer', g.observer], ['Observer ID', g.observerId],
    ['Technician', g.technician], ['Employee type', tr(g.employeeType || '')],
    ['Technician ID', g.technicianId], ['Equipment / Comm. number', g.equipmentNumber],
    ['Work type', tr(g.workType || '')], ['Date of visit', fmtDay(g.date)],
    ['Address', g.address], ['Supervisor', g.supervisor],
    ['Branch / Delegation', g.branch], ['City', g.city],
    ['Zone / Hub', g.zone], ['Region', g.region],
  ]);
  if (t.hasTechnicalData && v.technical && (v.technical.installationType || v.technical.tractionType)) {
    section('Technical data');
    pairs([['Installation type', tr(v.technical.installationType || '')], ['Traction type', tr(v.technical.tractionType || '')]]);
  }

  // ---------------- checklist ----------------
  const photoList = [];   // { id, caption }
  const tone = { conform: GOOD, variability: BAD, na: MUT };
  for (const sec of t.sections || []) {
    const resp = (v.responses || {})[sec.id] || {};
    section(sec.title);
    for (const it of sec.items) {
      const r = resp[it.id] || {};
      for (const pid of r.photos || []) photoList.push({ id: pid, caption: `${tr(sec.title)}: ${tr(it.text)}` });
      if (it.open) {
        font('bold', 8.8); const q = lines(tr(it.text), CW);
        font('normal', 9); const a = lines(r.remark || '-', CW);
        need(q.length * 4.1 + a.length * 4.2 + 5);
        font('bold', 8.8); doc.text(q, M, y); y += q.length * 4.1 + 0.8;
        font('normal', 9, r.remark ? INK : MUT); doc.text(a, M, y); y += a.length * 4.2 + 3.4;
        continue;
      }
      font('normal', 8.8); const q = lines(tr(it.text), CW - 40);
      font('italic', 8.2); const rem = r.remark ? lines(`${T('Remark')}: ${r.remark}`, CW - 6) : [];
      const h = q.length * 4.1 + (rem.length ? rem.length * 3.9 + 1.6 : 0) + 3.2;
      need(h);
      font('normal', 8.8); doc.text(q, M, y);
      const ans = ANSWERS.find((x) => x.id === r.answer);
      font('bold', 8.6, ans ? tone[ans.id] : MUT);
      doc.text(ans ? T(ans.label) : T('Not answered'), W - M, y, { align: 'right' });
      let yy = y + q.length * 4.1;
      if (rem.length) { font('italic', 8.2, MUT); doc.text(rem, M + 3, yy + 0.6); yy += rem.length * 3.9 + 1.6; }
      y = yy + 1.2; hr(y - 1.6, [236, 237, 240]); y += 2;
    }
  }

  // ---------------- JHA ----------------
  if (t.isJHA) {
    const traps = Object.entries(v.errorTraps || {}).filter(([, on]) => on).map(([k]) => k.split('::').map((p) => tr(p)).join(': '));
    section('Error traps');
    font('normal', 9, traps.length ? INK : MUT);
    const tl = lines(traps.length ? traps.join('   |   ') : tr('None identified'), CW);
    need(tl.length * 4.3 + 3); doc.text(tl, M, y); y += tl.length * 4.3 + 3;

    section('Job steps, hazards and controls');
    table(
      [{ label: '#', w: 7 }, { label: 'Job step', w: 44 }, { label: 'Danger zone', w: 24 }, { label: 'Potential hazards', w: 45 }, { label: 'Controls', w: 46 }, { label: 'Risk', w: 14 }],
      (v.jhaSteps || []).map((st, i) => [String(i + 1), st.step, labelOf(DANGER_ZONES, st.zone), st.hazard, st.control, tr(st.risk || '')]),
    );
  }

  // ---------------- Energy-Based Safety ----------------
  if ((v.energy || []).length) {
    section('Hazard Wheel — Energy-Based Safety');
    for (const e of v.energy) for (const pid of e.photos || []) photoList.push({ id: pid, caption: `${tr('Hazard Wheel')}: ${labelOf(ENERGY_TYPES, e.energyId)}` });
    table(
      [{ label: 'Energy', w: 21 }, { label: 'Danger zone', w: 23 }, { label: 'High energy', w: 17 }, { label: 'Direct control', w: 18 }, { label: 'Control type', w: 28 }, { label: 'Condition', w: 27 }, { label: 'Notes', w: 46 }],
      v.energy.map((e) => [
        labelOf(ENERGY_TYPES, e.energyId), labelOf(DANGER_ZONES, e.dangerZone), tr(e.highEnergy ? 'Yes' : 'No'),
        tr(e.directControl ? 'Yes' : 'No'), labelOf(CONTROL_HIERARCHY, e.controlType), labelOf(CONTROL_CONDITION, e.controlCondition), e.notes || '-',
      ]),
    );
  }

  // ---------------- actions ----------------
  if (actions.length) {
    section('Actions');
    table(
      [{ label: 'Action', w: 76 }, { label: 'Type', w: 24 }, { label: 'Priority', w: 17 }, { label: 'Owner', w: 24 }, { label: 'Due', w: 22 }, { label: 'Status', w: 17 }],
      actions.map((a) => [`${a.title || ''}${a.description ? '\n' + a.description : ''}`, tr(a.type || ''), tr(a.priority || ''), a.owner, a.dueDate, tr(a.status || '')]),
    );
  }

  // ---------------- photos ----------------
  const photos = [];
  for (const p of photoList) {
    const rec = await store.photo(p.id);
    if (!rec || !rec.dataURL) continue;
    const fmt = /^data:image\/png/i.test(rec.dataURL) ? 'PNG' : /^data:image\/jpe?g/i.test(rec.dataURL) ? 'JPEG' : null;
    const size = fmt ? await imageSize(rec.dataURL) : null;
    if (size) photos.push({ ...p, data: rec.dataURL, fmt, size });
  }
  if (photos.length) {
    section('Photos');
    const cellW = (CW - 8) / 3, boxH = 42;
    for (let i = 0; i < photos.length; i += 3) {
      need(boxH + 14);
      photos.slice(i, i + 3).forEach((ph, k) => {
        const x = M + k * (cellW + 4);
        const ratio = Math.min(cellW / ph.size.w, boxH / ph.size.h);
        try { doc.addImage(ph.data, ph.fmt, x, y, ph.size.w * ratio, ph.size.h * ratio); } catch { /* unreadable image: leave the cell empty */ }
        font('normal', 7, MUT); doc.text(doc.splitTextToSize(clean(ph.caption), cellW).slice(0, 2), x, y + boxH + 3.5);
      });
      y += boxH + 13;
    }
  }

  // ---------------- sign-off ----------------
  need(40); section('Sign-off');
  const sw = (CW - 12) / 3;
  [['Observer', g.observer], ['Technician', g.technician], ['Supervisor', g.supervisor]].forEach(([role, name], k) => {
    const x = M + k * (sw + 6);
    font('normal', 7.2, MUT); doc.text(T(role).toUpperCase(), x, y);
    font('normal', 9.5); doc.text(clean(name) || '-', x, y + 4.6);
    doc.setDrawColor(...MUT); doc.setLineWidth(0.2); doc.line(x, y + 19, x + sw, y + 19);
    font('normal', 7, MUT); doc.text(T('Signature / date'), x, y + 22.5);
  });
  y += 28;

  // ---------------- header + footer on every page ----------------
  const pages = doc.getNumberOfPages();
  const stamp = clean(new Date().toLocaleString(getLang(), { dateStyle: 'medium', timeStyle: 'short' }));
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    font('bold', 17, RED); doc.text('Schindler', M, 15.5);
    font('bold', 8.5); doc.text(T('Field visit report'), W - M, 12, { align: 'right' });
    font('normal', 7.6, MUT); doc.text(`${reportNo}  |  ${stamp}`, W - M, 16.2, { align: 'right' });
    hr(21);
    hr(H - 14);
    font('normal', 7, MUT);
    doc.text(T('Safety & Health Information Tool'), M, H - 9.5);
    doc.text(T('Schindler internal document'), W / 2, H - 9.5, { align: 'center' });
    doc.text(`${T('Page')} ${i} / ${pages}`, W - M, H - 9.5, { align: 'right' });
  }

  const name = `${clean(t.name || v.templateName)} ${g.city ? '- ' + clean(g.city) + ' ' : ''}- ${reportNo}`;
  doc.setProperties({ title: name, subject: T('Field visit report'), author: 'Schindler', creator: 'Safety & Health Information Tool' });
  return { blob: doc.output('blob'), filename: name.replace(/[^\p{L}\p{N}\- ]+/gu, '').replace(/\s+/g, '_') + '.pdf', pages };
}

// Open the report in a new browser tab. Call directly from a click handler: the
// tab is opened first (so pop-up blockers allow it) and filled when the PDF is ready.
export async function openVisitPdf(visitId) {
  const tab = window.open('', '_blank');
  if (tab) {
    tab.document.title = 'PDF';
    tab.document.body.innerHTML = `<p style="font:15px system-ui,sans-serif;padding:32px;color:#444">${tr('Preparing the PDF report…')}</p>`;
  }
  try {
    const { blob, filename } = await buildVisitPdf(visitId);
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
