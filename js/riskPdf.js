// riskPdf.js — a risk analysis (Safe Work Plan) as a Schindler-branded PDF:
// installation, activity, the verdict, and every step with its hazards, the
// controls ticked / not ticked and the initial vs. residual risk.

import { store } from './store.js';
import { ENERGY_TYPES, DANGER_ZONES } from './checklists.js';
import { tr, getLang } from './i18n.js';
import { planStats, hazardResidual, hazardRelease, indirectTicked, levelFor, controlFactor, HIERARCHY_LABEL, SEVERITY_LABEL, START_THRESHOLD, ALT_INDIRECT } from './riskEngine.js';
import { loadJsPdf, createReport, openPdfTab, clean, T, fmtDay, INK, MUT, GOOD, BAD, WARN, W, M, CW } from './pdfKit.js';

const ZONE_EXTRA = { landing: 'Landing', other: 'Other' };
const zoneLabel = (id) => { const z = DANGER_ZONES.find((x) => x.id === id); return z ? T(z.label) : ZONE_EXTRA[id] ? T(ZONE_EXTRA[id]) : '-'; };
const energyLabel = (id) => { const e = ENERGY_TYPES.find((x) => x.id === id); return e ? T(e.label) : clean(id || ''); };
const TONE = { bad: BAD, warn: WARN, ok: GOOD, good: GOOD, muted: MUT };

export async function buildRiskPdf(planId) {
  const [JsPDF, rec] = await Promise.all([loadJsPdf(), store.meta('riskplans')]);
  const plan = ((rec && rec.value) || []).find((p) => p.id === planId);
  if (!plan) throw new Error('Risk analysis not found');
  const s = planStats(plan), site = plan.site || {}, a = plan.analysis || {};
  const reportNo = 'RA-' + String(plan.createdAt || '').slice(0, 10).replace(/-/g, '') + '-' + String(plan.id).slice(-5).toUpperCase();

  const k = createReport(JsPDF);
  const { doc, font, lines, need, hr, section, pairs } = k;
  const verdictColor = TONE[s.verdict.tone] || MUT;

  // ---------------- title block ----------------
  font('bold', 16); doc.text(T('Safe Work Plan'), M, k.y + 2);
  const bx = W - M - 44, p = s.permit;
  const filled = p.answer === 'yes' || p.answer === 'no';
  if (filled) { doc.setFillColor(...verdictColor); doc.roundedRect(bx, k.y - 6, 44, 21, 2, 2, 'F'); }
  else { doc.setDrawColor(...verdictColor); doc.setLineWidth(0.5); doc.roundedRect(bx, k.y - 6, 44, 21, 2, 2, 'S'); }
  const boxInk = filled ? [255, 255, 255] : verdictColor;
  font('bold', 6.6, boxInk); doc.text(T('Work permit').toUpperCase(), bx + 22, k.y - 1.6, { align: 'center' });
  font('bold', 17, boxInk); doc.text(p.answer === 'yes' ? T('YES') : p.answer === 'no' ? T('NO') : '-', bx + 22, k.y + 5.6, { align: 'center' });
  font('bold', 6.4, boxInk);
  doc.text(doc.splitTextToSize(T(p.conditional ? 'with supervisor authorisation' : s.level.label).toUpperCase(), 41).slice(0, 2), bx + 22, k.y + 9.6, { align: 'center' });
  k.y += 7.4;
  font('normal', 9, MUT);
  doc.text(`${T('Report no.')} ${reportNo}   |   ${T('Risk analysis')}   |   ${fmtDay(plan.updatedAt || plan.createdAt)}`, M, k.y + 1);
  k.y += 9;

  // ---------------- installation + activity ----------------
  section('Installation');
  pairs([
    ['Site / building or address', site.name], ['City', site.city],
    ['Equipment / Comm. number', site.equipment], ['Work area', zoneLabel(plan.zone)],
    ['Frequency', tr(plan.frequency || '')], ['Updated', fmtDay(plan.updatedAt)],
  ]);
  section('Activity');
  font('normal', 9.5); const act = lines(plan.activity || '-', CW);
  for (const ln of act) { need(5); doc.text(ln, M, k.y); k.y += 4.5; }
  k.y += 2;

  // ---------------- result ----------------
  section('Result');
  font('bold', 11, verdictColor); doc.text(T(s.verdict.title), M, k.y + 0.5); k.y += 5.6;
  const vt = [tr(s.verdict.text), s.verdict.advice ? tr(s.verdict.advice) : ''].filter(Boolean).join(' ');
  font('normal', 9.2); const vl = lines(vt, CW); need(vl.length * 4.3 + 2); doc.text(vl, M, k.y); k.y += vl.length * 4.3 + 3.5;
  for (const r of p.reasons) {
    font('normal', 8.8); const rl = lines(`- ${tr(r.hazard)}: ${tr(r.text)}`, CW - 4);
    need(rl.length * 4 + 1); font('normal', 8.8, r.kind === 'blocked' ? BAD : WARN); doc.text(rl, M + 2, k.y); k.y += rl.length * 4 + 0.8;
  }
  if (p.reasons.length) k.y += 2;
  if (p.conditional) {
    font('bold', 9, p.authorised ? GOOD : WARN);
    const al = lines(p.authorised
      ? `${tr('Authorised by')} ${p.authorised.supervisor} - ${new Date(p.authorised.authorisedAt).toLocaleString(getLang(), { dateStyle: 'medium', timeStyle: 'short' })}`
      : tr('Supervisor authorisation pending — the work must not start until it is given.'), CW);
    need(al.length * 4.3 + 3); doc.text(al, M, k.y); k.y += al.length * 4.3 + 3;
  }
  if (s.hazards || s.dismissed) {
    // four figures in a row
    const figs = [
      ['Initial risk', String(s.initial)], ['Residual risk', String(s.residual)],
      ['Risk reduction', `-${s.reduction}%`], ['Controls in place', `${s.ticked} / ${s.controls}`],
    ];
    need(17);
    const fw = CW / figs.length;
    figs.forEach(([label, val], i) => {
      const x = M + i * fw;
      font('normal', 7.2, MUT); doc.text(T(label).toUpperCase(), x, k.y);
      font('bold', 13, i === 1 ? verdictColor : INK); doc.text(val, x, k.y + 6.4);
    });
    k.y += 11.5;
    const chips = [
      tr(`${s.hazards} hazards`), s.dismissed ? tr(`${s.dismissed} dismissed`) : '',
      tr(`${s.uncontrolled} high-energy without direct control`),
      `${T('Start threshold')}: ${START_THRESHOLD}`,
    ].filter(Boolean).join('   |   ');
    font('normal', 8.4, MUT); const cl = lines(chips, CW); doc.text(cl, M, k.y); k.y += cl.length * 4 + 2;
    const src = a.source === 'ai' ? `${tr('AI analysis')} · ${a.model || ''}` : a.source === 'sample' ? tr('Sample plan · built-in rules') : tr('Built-in rules · photos not analysed');
    font('italic', 8.2, MUT); doc.text(clean(`${tr('Source')}: ${src}`), M, k.y); k.y += 5;
    if (a.summary) { font('normal', 9); const sl = lines(tr(a.summary), CW); need(sl.length * 4.2 + 2); doc.text(sl, M, k.y); k.y += sl.length * 4.2 + 2; }
    if ((a.photoObservations || []).length) {
      font('bold', 8.8); need(8); doc.text(T('Seen in the photo'), M, k.y); k.y += 4.6;
      for (const o of a.photoObservations) {
        font('normal', 8.8); const ol = lines('- ' + o, CW - 3); need(ol.length * 4 + 1); doc.text(ol, M + 2, k.y); k.y += ol.length * 4 + 0.8;
      }
      k.y += 1.5;
    }
  }

  // ---------------- steps, hazards, controls ----------------
  const box = (x, yy, checked) => {
    doc.setDrawColor(...(checked ? GOOD : MUT)); doc.setLineWidth(0.3); doc.rect(x, yy - 2.7, 3, 3, 'S');
    if (checked) { doc.setDrawColor(...GOOD); doc.setLineWidth(0.5); doc.line(x + 0.6, yy - 1.2, x + 1.3, yy - 0.4); doc.line(x + 1.3, yy - 0.4, x + 2.5, yy - 2.3); }
  };
  (plan.steps || []).forEach((st, i) => {
    section(`${i + 1} · ${tr(st.title)}`);
    for (const h of st.hazards) {
      const res = hazardResidual(h), lvl = h.dismissed ? null : levelFor(res), rel = hazardRelease(h), open = rel === 'blocked';
      const nameW = CW - 48;
      font('bold', 9.4); const nl = lines(tr(h.name), nameW);
      need(nl.length * 4.4 + 12);
      // hazard header: name + tags on the left, risk on the right
      font('bold', 9.4, h.dismissed ? MUT : INK); doc.text(nl, M, k.y);
      const tags = [energyLabel(h.energy), h.highEnergy ? T('High energy') : '', h.dismissed ? '' : T(SEVERITY_LABEL[h.severity] || '')].filter(Boolean).join('  |  ');
      font('normal', 7.8, MUT); doc.text(tags, M, k.y + nl.length * 4.4 - 0.4);
      const col = h.dismissed ? MUT : TONE[lvl.tone] || INK;
      font('bold', 11, col);
      doc.text(h.dismissed ? `${h.risk} -> 0` : res < h.risk ? `${h.risk} -> ${res}` : String(res), W - M, k.y, { align: 'right' });
      font('bold', 7.4, col); doc.text(h.dismissed ? T('Not applicable').toUpperCase() : `${T('Risk').toUpperCase()}  |  ${T(lvl.label).toUpperCase()}`, W - M, k.y + 4, { align: 'right' });
      k.y += nl.length * 4.4 + 4.6;

      if (h.dismissed) {
        font('italic', 8.4, MUT);
        const dl = lines(`${tr('Dismissed')}${h.dismissed.reason ? ': ' + h.dismissed.reason : ''}`, CW - 6);
        need(dl.length * 4 + 3); doc.text(dl, M + 3, k.y); k.y += dl.length * 4 + 1;
      } else {
        const msg = open ? tr(`High energy (STKY) with no direct control. Tick a Direct control — or, as an alternative, at least ${ALT_INDIRECT} indirect controls.`)
          : rel === 'alt' ? tr(`No direct control: relying on ${indirectTicked(h)} indirect controls as an alternative. Supervisor authorisation required.`)
            : rel === 'high' ? tr('Direct control in place, but the residual risk is still above the start threshold. Tick more controls or get supervisor authorisation.') : '';
        if (msg) {
          font('bold', 8.2, open ? BAD : WARN); const ol = lines(msg, CW - 6);
          need(ol.length * 3.9 + 2); doc.text(ol, M + 3, k.y); k.y += ol.length * 3.9 + 1.6;
        }
        for (const c of h.controls) {
          const tag = `${T(c.direct ? 'Direct' : 'Indirect')} · ${T(HIERARCHY_LABEL[c.hierarchy] || '')} · -${Math.round((1 - controlFactor(c)) * 100)}%`;
          font('normal', 8.6); const cl = lines(tr(c.text) + (c.seenInPhoto ? ` (${tr('Seen in photo')})` : ''), CW - 58);
          const hh = cl.length * 3.95 + 1.5;
          need(hh);
          box(M + 3, k.y, !!c.checked);
          font('normal', 8.6, c.checked ? INK : MUT); doc.text(cl, M + 8.5, k.y);
          font(c.direct ? 'bold' : 'normal', 7.4, c.direct ? INK : MUT); doc.text(clean(tag), W - M, k.y, { align: 'right' });
          k.y += hh;
        }
      }
      k.y += 1.2; hr(k.y - 1, [236, 237, 240]); k.y += 3.4;
    }
  });

  if ((plan.steps || []).length) {
    need(12);
    font('normal', 7.8, MUT);
    const legend = lines(`${tr('Ticked box = control in place.')} ${tr('Work may start only when every hazard is below the start threshold and every high-energy hazard has a direct control in place.')} ${tr('Without a direct control, at least 2 indirect controls and the authorisation of the supervisor are required.')}`, CW);
    doc.text(legend, M, k.y); k.y += legend.length * 3.6 + 3;
  }

  await k.photoSection((plan.photoIds || []).map((id) => ({ id, caption: tr('Photo of the work area') })));
  k.signOff([['Prepared by', ''], ['Technician', ''], ['Supervisor', p.authorised ? p.authorised.supervisor : '']]);

  const where = [site.name, site.city].map(clean).filter(Boolean).join(' ');
  return k.finish({ heading: 'Safe Work Plan', reportNo, name: `${T('Safe Work Plan')} ${where ? '- ' + where + ' ' : ''}- ${reportNo}` });
}

// `before` (optional) runs first — e.g. to flush unsaved edits of the open plan.
export const openRiskPdf = (planId, before) => openPdfTab(async () => { if (before) await before(); return buildRiskPdf(planId); });
