// views/risk.js — Risk analysis (Safe Work Plan).
// The technician describes the activity in free text and attaches a photo of the
// work area. An AI agent reads both and proposes steps, hazards (Energy-Based
// Safety) and safeguards. Every safeguard ticked lowers the residual risk until
// the plan reaches the threshold at which work may start.

import { store } from '../store.js';
import * as sync from '../sync.js';
import { ENERGY_TYPES, DANGER_ZONES } from '../checklists.js';
import { esc, toast, confirmDialog, fmtDate, fmtDateTime, fileToCompressedDataURL } from '../utils.js';
import { icons } from '../icons.js';
import { openRiskPdf } from '../riskPdf.js';
import {
  newPlan, buildSteps, rulesPlan, planStats, hazardResidual, hazardUncontrolled, levelFor,
  controlFactor, HIERARCHY_LABEL, SEVERITY_LABEL, START_THRESHOLD, CONTROL_FACTOR,
  hazardRelease, indirectTicked, permitLabel, ALT_INDIRECT,
} from '../riskEngine.js';

const META_KEY = 'riskplans';
const ZONES = [...DANGER_ZONES.map((z) => [z.id, z.label]), ['landing', 'Landing'], ['other', 'Other']];
const FREQUENCIES = ['One-off', 'Daily', 'Weekly', 'Monthly', 'Quarterly', 'Once a year'];
const zoneLabel = (id) => (ZONES.find((z) => z[0] === id) || [null, ''])[1];
const energyOf = (id) => ENERGY_TYPES.find((e) => e.id === id) || { icon: '', label: id };

// Ask the model to write the plan in the interface language (English needs no hint).
const AI_LANG = { es: 'Spanish', de: 'German', fr: 'French', it: 'Italian' };
function aiLanguageHint() {
  const name = AI_LANG[(document.documentElement.lang || 'en').slice(0, 2)];
  return name ? `\n\nWrite the whole plan in ${name}.` : '';
}

let _plans = [];
let _saveTimer = null;

async function loadPlans() {
  const rec = await store.meta(META_KEY);
  _plans = rec && Array.isArray(rec.value) ? rec.value : [];
  return _plans;
}
function persist(plan) {
  if (plan) plan.updatedAt = new Date().toISOString();
  clearTimeout(_saveTimer);
  const st = document.getElementById('rkSaved'); if (st) st.textContent = 'Saving…';
  _saveTimer = setTimeout(async () => {
    await store.setMeta(META_KEY, _plans);
    const s2 = document.getElementById('rkSaved'); if (s2 && plan) s2.textContent = 'Saved · ' + fmtDateTime(plan.updatedAt);
  }, 400);
}
const siteOf = (p) => { const st = p.site || {}; return [st.name, st.city].filter(Boolean).join(' · '); };
const titleOf = (p) => { const t = (p.activity || '').trim(); return t ? (t.length > 78 ? t.slice(0, 77) + '…' : t) : 'Untitled risk analysis'; };

// =========================== list ===================================================
export async function renderRisk(root) {
  await loadPlans();
  const rows = _plans.slice().sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt))).map((p) => ({ p, s: planStats(p) }));
  const count = (k) => rows.filter((r) => r.s.verdict.key === k).length;
  const analysed = rows.filter((r) => r.s.hazards);
  const avgCut = analysed.length ? Math.round(analysed.reduce((a, r) => a + r.s.reduction, 0) / analysed.length) : null;
  const kpi = (label, value, sub, tone = '') => `<div class="kpi ${tone}"><div class="kpi-val">${value}</div><div class="kpi-lbl">${label}</div>${sub ? `<div class="kpi-sub">${sub}</div>` : ''}</div>`;

  root.innerHTML = `
    <header class="view-head">
      <div><h1>Risk analysis</h1><p class="muted">Safe Work Plans: describe the job, add a photo of the work area, and let the AI identify hazards and controls. Tick the controls in place to bring the risk down to the start threshold.</p></div>
      <a class="btn primary" href="#/risk/new">+ New risk analysis</a>
    </header>
    <section class="kpi-grid four">
      ${kpi('Plans', rows.length, '')}
      ${kpi('Work permit: yes', count('ok') + count('cond'), count('cond') ? `${count('cond')} with conditions` : 'all hazards below threshold', count('ok') + count('cond') ? 'good' : '')}
      ${kpi('Work permit: no', count('controls') + count('stop'), `${count('stop')} blocked (stop)`, count('stop') ? 'bad' : count('controls') ? 'warn' : '')}
      ${kpi('Avg. risk reduction', avgCut == null ? '—' : avgCut + '%', 'initial vs. residual')}
    </section>
    <div class="table-wrap">
      <table class="table">
        <thead><tr><th>Activity</th><th>Installation</th><th>Updated</th><th class="num">Risk (initial → residual)</th><th>Level</th><th>Work permit</th><th></th></tr></thead>
        <tbody id="rkRows">${rows.map(({ p, s }) => `
          <tr class="rowlink" data-id="${p.id}">
            <td><b>${esc(titleOf(p))}</b><div class="sub">${s.hazards || s.dismissed ? `${s.hazards} hazards · ${s.ticked}/${s.controls} controls in place${s.dismissed ? ` · ${s.dismissed} dismissed` : ''}` : 'Not analysed yet'}</div></td>
            <td>${esc(siteOf(p) || '—')}<div class="sub">${esc(zoneLabel(p.zone) || '')}</div></td>
            <td class="nowrap">${fmtDate(p.updatedAt)}</td>
            <td class="num nowrap">${s.hazards ? `${s.initial} → <b>${s.residual}</b>` : '—'}</td>
            <td>${s.hazards ? `<span class="rk-lvl ${s.level.tone}">${s.level.label}</span>` : '—'}</td>
            <td><span class="rk-verdict-pill ${s.verdict.tone}">${permitLabel(s)}</span></td>
            <td class="num nowrap"><button class="icon-btn pdf-btn" data-pdf="${p.id}" title="PDF report" aria-label="PDF report">${icons.pdf}<span>PDF</span></button><button class="icon-btn" data-del="${p.id}" title="Delete" aria-label="Delete risk analysis">${icons.trash}</button></td>
          </tr>`).join('') || `<tr><td colspan="7" class="empty"><b>No risk analyses yet.</b><br>Describe a job and attach a photo of the work area to get a Safe Work Plan.<br><br><a class="btn primary" href="#/risk/new">+ New risk analysis</a></td></tr>`}</tbody>
      </table>
    </div>`;

  root.querySelector('#rkRows').addEventListener('click', async (e) => {
    const pdf = e.target.closest('[data-pdf]');
    if (pdf) { e.stopPropagation(); openRiskPdf(pdf.dataset.pdf); return; }
    const del = e.target.closest('[data-del]');
    if (del) {
      e.stopPropagation();
      if (!(await confirmDialog('Delete this risk analysis?'))) return;
      const plan = _plans.find((x) => x.id === del.dataset.del);
      for (const id of (plan && plan.photoIds) || []) await store.delPhoto(id);
      _plans = _plans.filter((x) => x.id !== del.dataset.del);
      await store.setMeta(META_KEY, _plans);
      toast('Risk analysis deleted'); renderRisk(root);
      return;
    }
    const tr = e.target.closest('tr.rowlink');
    if (tr) location.hash = '#/risk/' + tr.dataset.id;
  });
}

// =========================== editor ==================================================
export async function renderRiskPlan(root, { id }) {
  await loadPlans();
  let plan;
  if (id === 'new') {
    plan = newPlan(); _plans.unshift(plan);
    await store.setMeta(META_KEY, _plans);
    history.replaceState(null, '', '#/risk/' + plan.id);
  } else plan = _plans.find((p) => p.id === id);
  if (!plan) { root.innerHTML = '<p class="empty">Risk analysis not found.</p>'; return; }

  root.innerHTML = `
    <div class="form-head">
      <div>
        <a class="back" href="#/risk">← Risk analysis</a>
        <h1>Safe Work Plan</h1>
        <div class="form-sub"><span id="rkPill"></span><span id="rkSaved" class="save-state">Saved · ${fmtDateTime(plan.updatedAt)}</span></div>
      </div>
      <div class="form-head-actions"><button class="btn" id="rkPdf">${icons.pdf} PDF report</button><button class="btn ghost danger" id="rkDelete">Delete</button></div>
    </div>

    <section class="card">
      <h3>1 · Where is the installation?</h3>
      <div class="grid2">
        <label class="fld"><span>Site / building or address</span><input id="rkSite" value="${esc((plan.site || {}).name || '')}" placeholder="e.g. Residencial Gran Vía 21"/></label>
        <label class="fld"><span>City</span><input id="rkCity" value="${esc((plan.site || {}).city || '')}" placeholder="e.g. Madrid"/></label>
        <label class="fld"><span>Equipment / Comm. number <span class="opt">(optional)</span></span><input id="rkEquip" value="${esc((plan.site || {}).equipment || '')}" placeholder="e.g. EQ204417"/></label>
        <label class="fld"><span>Work area</span><select id="rkZone"><option value="">—</option>${ZONES.map(([v, l]) => `<option value="${v}" ${plan.zone === v ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
      </div>
    </section>

    <section class="card">
      <h3>2 · Describe the activity</h3>
      <label class="fld"><span>What are you going to do? Write it in your own words.</span>
        <textarea id="rkActivity" rows="4" placeholder="Example: I need to access the machine room through the roof hatch and adjust the brake on the traction machine. Two technicians, the lift stays out of service.">${esc(plan.activity)}</textarea></label>
      <div class="grid2 rk-meta">
        <label class="fld"><span>Frequency</span><select id="rkFreq"><option value="">—</option>${FREQUENCIES.map((f) => `<option ${plan.frequency === f ? 'selected' : ''}>${f}</option>`).join('')}</select></label>
      </div>
      <div class="fld"><span>Photo of the work area <span class="opt">(car roof, machine room, pit… up to 4)</span></span>
        <div class="photos" id="rkPhotos"></div>
        <label class="photo-add" id="rkPhotoAdd">${icons.camera} Add photo<input type="file" accept="image/*" capture="environment" hidden id="rkPhotoInput"></label>
      </div>
      <div class="rk-run">
        <button class="btn primary" id="rkAnalyse">${icons.intel} <span>${plan.steps.length ? 'Analyse again' : 'Analyse with AI'}</span></button>
        <span class="rk-ai-state" id="rkAiState">Checking the AI service…</span>
      </div>
    </section>

    <div id="rkResult"></div>`;

  const $ = (sel) => root.querySelector(sel);
  const act = $('#rkActivity');
  act.addEventListener('input', () => { plan.activity = act.value; persist(plan); });
  plan.site = plan.site || { name: '', city: '', equipment: '' };
  for (const [sel, key] of [['#rkSite', 'name'], ['#rkCity', 'city'], ['#rkEquip', 'equipment']]) {
    $(sel).addEventListener('input', (e) => { plan.site[key] = e.target.value; persist(plan); });
  }
  $('#rkZone').addEventListener('change', (e) => { plan.zone = e.target.value; persist(plan); });
  $('#rkFreq').addEventListener('change', (e) => { plan.frequency = e.target.value; persist(plan); });
  // save what is on screen first, then build the report from the stored plan
  $('#rkPdf').addEventListener('click', () => openRiskPdf(plan.id, async () => { clearTimeout(_saveTimer); await store.setMeta(META_KEY, _plans); }));
  $('#rkDelete').addEventListener('click', async () => {
    if (!(await confirmDialog('Delete this risk analysis?'))) return;
    for (const pid of plan.photoIds || []) await store.delPhoto(pid);
    _plans = _plans.filter((x) => x.id !== plan.id);
    clearTimeout(_saveTimer); await store.setMeta(META_KEY, _plans);
    toast('Risk analysis deleted'); location.hash = '#/risk';
  });

  // --- photos -------------------------------------------------------------------
  const photoCache = {};
  async function paintPhotos() {
    const host = $('#rkPhotos');
    const parts = [];
    for (const pid of plan.photoIds || []) {
      if (!photoCache[pid]) { const rec = await store.photo(pid); photoCache[pid] = rec ? rec.dataURL : null; }
      if (photoCache[pid]) parts.push(`<div class="thumb rk-thumb"><img src="${photoCache[pid]}" alt="Work area photo"/><button class="thumb-del" data-ph="${pid}" aria-label="Remove photo">×</button></div>`);
    }
    host.innerHTML = parts.join('');
    $('#rkPhotoAdd').style.display = (plan.photoIds || []).length >= 4 ? 'none' : '';
  }
  $('#rkPhotoInput').addEventListener('change', async (e) => {
    const file = e.target.files[0]; e.target.value = '';
    if (!file) return;
    try {
      const dataURL = await fileToCompressedDataURL(file, 1280, 0.72);
      const pid = await store.savePhoto(dataURL);
      photoCache[pid] = dataURL;
      plan.photoIds = [...(plan.photoIds || []), pid]; persist(plan); paintPhotos();
    } catch { toast('Could not read that image', 'bad'); }
  });
  $('#rkPhotos').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-ph]'); if (!b) return;
    plan.photoIds = plan.photoIds.filter((x) => x !== b.dataset.ph);
    await store.delPhoto(b.dataset.ph); persist(plan); paintPhotos();
  });

  // --- AI availability --------------------------------------------------------------
  let ai = { enabled: false, reason: 'checking' };
  sync.aiStatus().then((st) => {
    ai = st;
    const elS = $('#rkAiState'); if (!elS) return;
    elS.className = 'rk-ai-state ' + (st.enabled ? 'on' : 'off');
    if (st.enabled) { elS.innerHTML = `AI ready · your text and photos will be analysed <span data-no-i18n>(${esc(st.model)})</span>`; return; }
    elS.textContent = st.reason === 'no_backend' ? 'No server connected — the built-in rule library will be used (photos are not analysed).'
        : st.reason === 'unreachable' ? 'The server is not reachable right now — the built-in rule library will be used.'
          : 'AI is not configured on the server — the built-in rule library will be used (photos are not analysed).';
  });

  // --- analysis -----------------------------------------------------------------
  $('#rkAnalyse').addEventListener('click', async () => {
    const text = (plan.activity || '').trim();
    if (!siteOf(plan)) { toast('Tell us first where the installation is (site or city).', 'bad'); $('#rkSite').focus(); return; }
    if (text.length < 10) { toast('Describe the activity first (at least one sentence).', 'bad'); act.focus(); return; }
    if (plan.steps.length && !(await confirmDialog('Run the analysis again? The current hazards and ticked controls will be replaced.'))) return;
    const btn = $('#rkAnalyse'); btn.disabled = true;
    let raw = null, source = 'rules', model = null, note = '';
    if (ai.enabled) {
      btn.innerHTML = '<span>Analysing text and photos… this can take up to a minute</span>';
      $('#rkResult').innerHTML = '<div class="card rk-wait"><div class="rk-spinner"></div><div><b>The AI is studying the activity and the work area.</b><br><span class="muted">Identifying job steps, energy sources and the controls that apply.</span></div></div>';
      try {
        const images = (plan.photoIds || []).map((pid) => photoCache[pid]).filter(Boolean);
        const where = [zoneLabel(plan.zone), siteOf(plan)].filter(Boolean).join(' — ');
        const res = await sync.aiRiskAnalysis({ activity: text + aiLanguageHint(), frequency: plan.frequency, zone: where, images });
        raw = res.plan; source = 'ai'; model = res.model;
      } catch (err) {
        note = err.message || 'The AI service failed.';
      }
    }
    if (!raw) raw = rulesPlan({ activity: text, zone: plan.zone });
    plan.steps = buildSteps(raw.steps);
    plan.permit = null;
    plan.analysis = { source, model, at: new Date().toISOString(), summary: raw.summary || '', photoObservations: raw.photoObservations || [], note };
    persist(plan);
    btn.disabled = false; btn.innerHTML = `${icons.intel} <span>Analyse again</span>`;
    paintResult();
    if (source === 'ai') toast('AI analysis complete', 'good');
    else toast(note ? 'AI unavailable — used the built-in rules instead' : 'Plan generated with the built-in rules', note ? 'bad' : 'info');
    const res = $('#rkResult'); if (res) res.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  // --- result: verdict + steps ------------------------------------------------------
  function paintPill() {
    const s = planStats(plan);
    $('#rkPill').innerHTML = `<span class="rk-verdict-pill ${s.verdict.tone}">${permitLabel(s)}</span>`;
  }

  function hazardHTML(h) {
    if (h.dismissed) {
      const en0 = energyOf(h.energy);
      return `
      <div class="rk-haz dismissed" data-haz="${h.id}">
        <div class="rk-haz-head">
          <div class="rk-haz-name"><b><s>${esc(h.name)}</s></b>
            <div class="rk-haz-tags"><span class="rk-energy">${en0.icon} ${esc(en0.label)}</span><span class="rk-na">Not applicable</span></div>
          </div>
          <div class="rk-score good"><small>RISK</small><span><s>${h.risk}</s> <b>0</b></span><em>Dismissed</em></div>
        </div>
        <div class="rk-add">
          <input type="text" value="${esc(h.dismissed.reason || '')}" placeholder="Why does it not apply here? (optional)" data-reason="${h.id}" aria-label="Reason"/>
          <button class="btn small" data-restore="${h.id}">Restore hazard</button>
        </div>
      </div>`;
    }
    const res = hazardResidual(h), lvl = levelFor(res), en = energyOf(h.energy), rel = hazardRelease(h), open = rel === 'blocked';
    const pct = Math.max(4, Math.round((res / 400) * 100));
    return `
      <div class="rk-haz ${open ? 'open' : rel === 'alt' || rel === 'high' ? 'cond' : ''}" data-haz="${h.id}">
        <div class="rk-haz-head">
          <div class="rk-haz-name"><b>${esc(h.name)}</b>
            <div class="rk-haz-tags"><span class="rk-energy">${en.icon} ${esc(en.label)}</span>${h.highEnergy ? '<span class="rk-he">High energy</span>' : ''}<span class="rk-sev">${esc(SEVERITY_LABEL[h.severity] || '')}</span></div>
          </div>
          <div class="rk-haz-side">
            <div class="rk-score ${lvl.tone}"><small>RISK</small><span>${res < h.risk ? `<s>${h.risk}</s> ` : ''}<b>${res}</b></span><em>${lvl.label}</em></div>
            <button class="linklike rk-dismiss" data-dismiss="${h.id}" title="The analysis got this wrong — remove this hazard">Not applicable</button>
          </div>
        </div>
        <div class="rk-bar"><i class="${lvl.tone}" style="width:${pct}%"></i><u style="left:${(START_THRESHOLD / 400) * 100}%" title="Start threshold"></u></div>
        ${open ? `<p class="rk-open-msg">High energy (STKY) with no direct control. Tick a Direct control — or, as an alternative, at least ${ALT_INDIRECT} indirect controls.</p>` : ''}
        ${rel === 'alt' ? `<p class="rk-open-msg alt">No direct control: relying on ${indirectTicked(h)} indirect controls as an alternative. Supervisor authorisation required.</p>` : ''}
        ${rel === 'high' ? '<p class="rk-open-msg alt">Direct control in place, but the residual risk is still above the start threshold. Tick more controls or get supervisor authorisation.</p>' : ''}
        <div class="rk-ctls">
          ${h.controls.map((c) => `
            <label class="rk-ctl ${c.checked ? 'on' : ''}">
              <input type="checkbox" data-ctl="${c.id}" ${c.checked ? 'checked' : ''}/>
              <span class="rk-ctl-tx">${esc(c.text)}${c.seenInPhoto ? '<span class="rk-seen">Seen in photo</span>' : ''}</span>
              <span class="rk-tag ${c.direct ? 'direct' : 'indirect'}">${c.direct ? 'Direct' : 'Indirect'}</span>
              <span class="rk-tag h-${c.hierarchy}">${HIERARCHY_LABEL[c.hierarchy]}</span>
              <span class="rk-cut">−${Math.round((1 - controlFactor(c)) * 100)}%</span>
            </label>`).join('')}
        </div>
        <div class="rk-add">
          <input type="text" placeholder="Add another control or action…" data-newtx="${h.id}" aria-label="New control"/>
          <select data-newkind="${h.id}" aria-label="Type"><option value="direct">Direct (engineering)</option><option value="engineering">Indirect · Engineering</option><option value="administrative" selected>Indirect · Admin</option><option value="ppe">Indirect · PPE</option></select>
          <button class="btn small" data-addctl="${h.id}">Add</button>
        </div>
      </div>`;
  }

  function paintResult() {
    paintPill();
    const host = $('#rkResult');
    if (!plan.steps.length) { host.innerHTML = ''; return; }
    const s = planStats(plan), p = s.permit, a = plan.analysis || {};
    const src = a.source === 'ai' ? `AI analysis · ${esc(a.model || '')}` : a.source === 'sample' ? 'Sample plan · built-in rules' : 'Built-in rules · photos not analysed';
    host.innerHTML = `
      <section class="rk-verdict ${s.verdict.tone}" id="rkVerdict">
        <div class="rk-verdict-main">
          <div class="rk-permit ${p.answer || ''}"><small>Work permit</small><b>${p.answer === 'yes' ? 'YES' : p.answer === 'no' ? 'NO' : '—'}</b></div>
          <div><h2>${esc(s.verdict.title)}</h2><p><span>${esc(s.verdict.text)}</span>${s.verdict.advice ? ` <span>${esc(s.verdict.advice)}</span>` : ''}</p></div>
        </div>
        <div class="rk-meter">
          <div class="rk-meter-nums"><span>Initial <b>${s.initial}</b></span><span>Residual <b>${s.residual}</b></span><span class="rk-meter-cut">−${s.reduction}%</span></div>
          <div class="rk-meter-bar"><i style="width:${s.initial ? Math.max(3, Math.round((s.residual / s.initial) * 100)) : 0}%"></i></div>
          <div class="rk-meter-chips"><span class="rk-lvl ${s.level.tone}">${s.level.label}</span><span>${s.hazards} hazards</span>${s.dismissed ? `<span>${s.dismissed} dismissed</span>` : ''}<span>${s.ticked}/${s.controls} controls in place</span><span class="${s.uncontrolled ? 'bad' : 'good'}">${s.uncontrolled} high-energy without direct control</span></div>
        </div>
        ${p.reasons.length ? `<ul class="rk-reasons">${p.reasons.map((r) => `<li class="${r.kind}"><b>${esc(r.hazard)}</b><span>${esc(r.text)}</span></li>`).join('')}</ul>` : ''}
        ${p.conditional ? `<div class="rk-auth">${p.authorised
          ? `<div class="rk-auth-ok">${icons.actions}<span>Authorised by</span> <b>${esc(p.authorised.supervisor)}</b><span class="muted" data-no-i18n>· ${fmtDateTime(p.authorised.authorisedAt)}</span></div><button class="btn small" id="rkUnauth">Withdraw authorisation</button>`
          : `<label class="fld"><span>Supervisor who authorises the work</span><input id="rkSup" placeholder="Name and surname" autocomplete="off"/></label><button class="btn primary" id="rkAuth">Authorise</button>`}</div>` : ''}
      </section>

      <section class="card rk-ai-card">
        <div class="card-head"><h3>3 · What the analysis found</h3><span class="rk-src ${a.source === 'ai' ? 'ai' : ''}">${src}</span></div>
        ${a.note ? `<p class="rk-note">AI analysis failed: ${esc(a.note)} The built-in rules were used instead.</p>` : ''}
        ${a.summary ? `<p class="rk-summary">${esc(a.summary)}</p>` : ''}
        ${(a.photoObservations || []).length ? `<div class="rk-obs"><b>Seen in the photo</b><ul>${a.photoObservations.map((o) => `<li>${esc(o)}</li>`).join('')}</ul></div>` : ''}
      </section>

      <div class="rk-legend"><b>4 · Tick the controls that are in place.</b> <span class="rk-tag direct">Direct</span> controls act on the energy itself and still work if someone makes a mistake (−${Math.round((1 - CONTROL_FACTOR.direct) * 100)}%). <span class="rk-tag indirect">Indirect</span> controls help; at least ${ALT_INDIRECT} of them can stand in for a missing direct control, but only with supervisor authorisation. Work may start when every hazard is below ${START_THRESHOLD}. If a hazard does not apply here, mark it <b>Not applicable</b> and its risk drops to 0.</div>

      ${plan.steps.map((st, i) => `
        <section class="card rk-step">
          <h3><span class="rk-step-n">${i + 1}</span>${esc(st.title)}</h3>
          ${st.hazards.map(hazardHTML).join('')}
        </section>`).join('')}`;
  }

  $('#rkResult').addEventListener('change', (e) => {
    const cb = e.target.closest('[data-ctl]'); if (!cb) return;
    for (const st of plan.steps) for (const h of st.hazards) {
      const c = h.controls.find((x) => x.id === cb.dataset.ctl);
      if (c) { c.checked = cb.checked; plan.permit = null; persist(plan); const y = window.scrollY; paintResult(); window.scrollTo(0, y); return; }
    }
  });
  const findHazard = (hid) => { for (const st of plan.steps) { const h = st.hazards.find((x) => x.id === hid); if (h) return h; } return null; };
  const repaint = () => { persist(plan); const y = window.scrollY; paintResult(); window.scrollTo(0, y); };
  const changed = () => { plan.permit = null; repaint(); };   // the controls changed: a previous authorisation no longer stands
  $('#rkResult').addEventListener('input', (e) => {
    const r = e.target.closest('[data-reason]'); if (!r) return;
    const h = findHazard(r.dataset.reason); if (h && h.dismissed) { h.dismissed.reason = r.value; persist(plan); }
  });
  $('#rkResult').addEventListener('click', async (e) => {
    const dis = e.target.closest('[data-dismiss]');
    if (dis) {
      const h = findHazard(dis.dataset.dismiss); if (!h) return;
      if (h.highEnergy && !(await confirmDialog('This is a high-energy hazard. Mark it as not applicable to this job? Its risk will count as 0.'))) return;
      const me = sync.currentUser();
      h.dismissed = { reason: '', at: new Date().toISOString(), by: me ? me.username : '' };
      changed(); return;
    }
    const rs = e.target.closest('[data-restore]');
    if (rs) { const h = findHazard(rs.dataset.restore); if (h) { h.dismissed = null; changed(); } return; }
    if (e.target.closest('#rkAuth')) {
      const name = (root.querySelector('#rkSup').value || '').trim();
      if (!name) { toast('Write the name of the supervisor who authorises the work.', 'bad'); root.querySelector('#rkSup').focus(); return; }
      plan.permit = { supervisor: name, authorisedAt: new Date().toISOString() };
      repaint(); toast('Work authorised by the supervisor', 'good'); return;
    }
    if (e.target.closest('#rkUnauth')) { changed(); return; }
    const add = e.target.closest('[data-addctl]'); if (!add) return;
    const hid = add.dataset.addctl;
    const tx = root.querySelector(`[data-newtx="${hid}"]`), kind = root.querySelector(`[data-newkind="${hid}"]`);
    const text = (tx.value || '').trim(); if (!text) { tx.focus(); return; }
    for (const st of plan.steps) {
      const h = st.hazards.find((x) => x.id === hid);
      if (h) {
        h.controls.push({ id: 'ctl_' + Date.now().toString(36), text, hierarchy: kind.value === 'direct' ? 'engineering' : kind.value, direct: kind.value === 'direct', seenInPhoto: false, checked: true, custom: true });
        plan.permit = null; persist(plan); const y = window.scrollY; paintResult(); window.scrollTo(0, y); return;
      }
    }
  });

  await paintPhotos();
  paintResult();
}
