// visitPdf.js — the complete field visit as a Schindler-branded PDF report.
// Works for every visit type (SAFE, Safety Inspection, Mini OLE, JHA).

import { store, visitScore } from './store.js';
import { getTemplate, ANSWERS, ENERGY_TYPES, DANGER_ZONES, CONTROL_HIERARCHY, CONTROL_CONDITION } from './checklists.js';
import { tr } from './i18n.js';
import { loadJsPdf, createReport, openPdfTab, clean, T, fmtDay, INK, MUT, LINE, GOOD, BAD, WARN, W, M, CW } from './pdfKit.js';

const labelOf = (list, id) => { const x = list.find((e) => e.id === id); return x ? T(x.label) : clean(id || '-'); };

export async function buildVisitPdf(visitId) {
  const [JsPDF, v, allActions] = await Promise.all([loadJsPdf(), store.visit(visitId), store.actions()]);
  if (!v) throw new Error('Visit not found');
  const t = getTemplate(v.templateId) || { sections: [], name: v.templateName };
  const g = v.general || {};
  const score = visitScore(v);
  const actions = allActions.filter((a) => a.visitId === v.id);
  const reportNo = 'FV-' + String(g.date || v.createdAt || '').slice(0, 10).replace(/-/g, '') + '-' + String(v.id).slice(-5).toUpperCase();

  const k = createReport(JsPDF);
  const { doc, font, lines, need, hr, section, pairs, table } = k;

  // ---------------- title block ----------------
  font('bold', 16); const title = lines(tr(t.name || v.templateName), CW - 46); doc.text(title, M, k.y + 2);
  // score box
  const bx = W - M - 38;
  doc.setDrawColor(...LINE); doc.setLineWidth(0.3); doc.roundedRect(bx, k.y - 5, 38, 19, 2, 2, 'S');
  const sc = score.score;
  font('bold', 17, sc == null ? MUT : sc >= 90 ? GOOD : sc >= 75 ? WARN : BAD);
  doc.text(sc == null ? '-' : sc + '%', bx + 19, k.y + 4, { align: 'center' });
  font('normal', 7, MUT); doc.text(T('Compliance').toUpperCase(), bx + 19, k.y + 9.5, { align: 'center' });
  k.y += title.length * 6.4 + 1;
  font('normal', 9, MUT);
  doc.text(`${T('Report no.')} ${reportNo}   |   ${T(v.status === 'draft' ? 'Draft' : 'Submitted')}   |   ${fmtDay(g.date || v.createdAt)}`, M, k.y + 1);
  k.y += 9;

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
        font('bold', 8.8); doc.text(q, M, k.y); k.y += q.length * 4.1 + 0.8;
        font('normal', 9, r.remark ? INK : MUT); doc.text(a, M, k.y); k.y += a.length * 4.2 + 3.4;
        continue;
      }
      font('normal', 8.8); const q = lines(tr(it.text), CW - 40);
      font('italic', 8.2); const rem = r.remark ? lines(`${T('Remark')}: ${r.remark}`, CW - 6) : [];
      const h = q.length * 4.1 + (rem.length ? rem.length * 3.9 + 1.6 : 0) + 3.2;
      need(h);
      font('normal', 8.8); doc.text(q, M, k.y);
      const ans = ANSWERS.find((x) => x.id === r.answer);
      font('bold', 8.6, ans ? tone[ans.id] : MUT);
      doc.text(ans ? T(ans.label) : T('Not answered'), W - M, k.y, { align: 'right' });
      let yy = k.y + q.length * 4.1;
      if (rem.length) { font('italic', 8.2, MUT); doc.text(rem, M + 3, yy + 0.6); yy += rem.length * 3.9 + 1.6; }
      k.y = yy + 1.2; hr(k.y - 1.6, [236, 237, 240]); k.y += 2;
    }
  }

  // ---------------- JHA ----------------
  if (t.isJHA) {
    const traps = Object.entries(v.errorTraps || {}).filter(([, on]) => on).map(([k]) => k.split('::').map((p) => tr(p)).join(': '));
    section('Error traps');
    font('normal', 9, traps.length ? INK : MUT);
    const tl = lines(traps.length ? traps.join('   |   ') : tr('None identified'), CW);
    need(tl.length * 4.3 + 3); doc.text(tl, M, k.y); k.y += tl.length * 4.3 + 3;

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

  await k.photoSection(photoList);
  k.signOff([['Observer', g.observer], ['Technician', g.technician], ['Supervisor', g.supervisor]]);

  return k.finish({
    heading: 'Field visit report', reportNo,
    name: `${clean(t.name || v.templateName)} ${g.city ? '- ' + clean(g.city) + ' ' : ''}- ${reportNo}`,
  });
}

export const openVisitPdf = (visitId) => openPdfTab(() => buildVisitPdf(visitId));
