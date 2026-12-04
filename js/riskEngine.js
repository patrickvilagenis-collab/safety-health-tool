// riskEngine.js — Safe Work Plan scoring (Energy-Based Safety) + built-in rules.
//
// Model: every hazard starts at a risk score set by its credible worst outcome.
// Each safeguard the technician ticks multiplies the score down; a DIRECT control
// (targets the energy, works when verified, survives human error) removes far
// more than an indirect one. A high-energy hazard can never be released without
// at least one direct control ticked, whatever its number says.

import { uid } from './utils.js';

export const SEVERITY_RISK = { low: 70, medium: 150, high: 320, critical: 400 };
export const SEVERITY_LABEL = { low: 'First aid', medium: 'Medical treatment', high: 'Serious injury', critical: 'Fatality / life-altering' };

// Share of the risk that remains after a ticked control.
export const CONTROL_FACTOR = { direct: 0.45, engineering: 0.8, administrative: 0.88, ppe: 0.9 };
export const HIERARCHY_LABEL = { engineering: 'Engineering', administrative: 'Admin', ppe: 'PPE' };

export const LEVELS = [
  { n: 4, min: 300, label: 'Level 4', tone: 'bad', title: 'Higher priority', advice: 'Additional controls are required. Do not start until the risk is reduced to Level 2 or below.' },
  { n: 3, min: 150, label: 'Level 3', tone: 'warn', title: 'Controls required', advice: 'Implement more of the listed controls before starting.' },
  { n: 2, min: 70, label: 'Level 2', tone: 'ok', title: 'Proceed with caution', advice: 'Work may start. Keep the ticked controls in place for the whole task.' },
  { n: 1, min: 0, label: 'Level 1', tone: 'good', title: 'Acceptable', advice: 'Residual risk is low with the controls in place.' },
];
export const START_THRESHOLD = 150; // every hazard must end below this

export const levelFor = (score) => LEVELS.find((l) => score >= l.min);
export const controlFactor = (c) => (c.direct ? CONTROL_FACTOR.direct : (CONTROL_FACTOR[c.hierarchy] || CONTROL_FACTOR.administrative));

export function hazardResidual(h) {
  if (h.dismissed) return 0;            // judged not applicable by the user
  let r = h.risk;
  for (const c of h.controls) if (c.checked) r *= controlFactor(c);
  return Math.max(10, Math.round(r));
}
// High energy with no direct control ticked = exposure that cannot be released.
export const hazardUncontrolled = (h) => !h.dismissed && !!h.highEnergy && !h.controls.some((c) => c.direct && c.checked);

// --- work permit -------------------------------------------------------------------
// Can the work start? The answer comes from each hazard:
//   ok       controlled: below the start threshold, and for high energy (STKY)
//            a direct control is in place
//   alt      high energy with NO direct control but at least ALT_INDIRECT indirect
//            controls in place — an alternative that needs supervisor authorisation
//   high     high energy with a direct control in place, residual risk still above
//            the threshold — also needs supervisor authorisation (never stricter
//            than the alternative above)
//   blocked  high energy with neither a direct control nor that alternative
//   more     (not high energy) still above the start threshold — tick more controls
//   na       dismissed as not applicable
export const ALT_INDIRECT = 2;
export const indirectTicked = (h) => h.controls.filter((c) => !c.direct && c.checked).length;
export function hazardRelease(h) {
  if (h.dismissed) return 'na';
  if (hazardUncontrolled(h)) return indirectTicked(h) >= ALT_INDIRECT ? 'alt' : 'blocked';
  if (hazardResidual(h) < START_THRESHOLD) return 'ok';
  return h.highEnergy ? 'high' : 'more';
}

export function planStats(plan) {
  const all = (plan.steps || []).flatMap((s) => s.hazards);
  const hazards = all.filter((h) => !h.dismissed);   // dismissed hazards count as zero risk
  const dismissed = all.length - hazards.length;
  const initial = hazards.reduce((a, h) => a + h.risk, 0);
  const residual = hazards.reduce((a, h) => a + hazardResidual(h), 0);
  const worst = hazards.reduce((a, h) => Math.max(a, hazardResidual(h)), 0);
  const uncontrolled = hazards.filter(hazardUncontrolled).length;
  const overThreshold = hazards.filter((h) => hazardResidual(h) >= START_THRESHOLD).length;
  const controls = hazards.flatMap((h) => h.controls);
  const level = levelFor(worst) || LEVELS[3];

  const by = { blocked: [], more: [], alt: [], high: [] };
  const cond = () => [...by.alt, ...by.high];
  for (const h of hazards) { const r = hazardRelease(h); if (by[r]) by[r].push(h); }
  const n = (list, one, many) => `${list.length} ${list.length === 1 ? one : many}`;
  let verdict;
  if (all.length && !hazards.length) verdict = { key: 'ok', tone: 'good', title: 'Yes — work can start', text: 'Every hazard proposed by the analysis was dismissed as not applicable.' };
  else if (!hazards.length) verdict = { key: 'none', tone: 'muted', title: 'Not analysed yet', text: 'Describe the activity, add a photo and run the analysis.' };
  else if (by.blocked.length) verdict = { key: 'stop', tone: 'bad', title: 'No — do not start work',
    text: `${n(by.blocked, 'high-energy hazard has', 'high-energy hazards have')} no direct control in place.`,
    advice: `Tick a direct control or, as an alternative, at least ${ALT_INDIRECT} indirect controls.` };
  else if (by.more.length) verdict = { key: 'controls', tone: 'warn', title: 'No — more controls needed',
    text: `${n(by.more, 'hazard is', 'hazards are')} still above the start threshold.`, advice: 'Tick the controls you have put in place.' };
  else if (cond().length) verdict = { key: 'cond', tone: 'warn', title: 'Yes — only with supervisor authorisation',
    text: cond().length === 1
      ? '1 high-energy hazard is not fully controlled: it relies on indirect controls or its residual risk is still above the start threshold.'
      : `${cond().length} high-energy hazards are not fully controlled: they rely on indirect controls or their residual risk is still above the start threshold.`,
    advice: 'The supervisor must authorise the work before it starts.' };
  else verdict = { key: 'ok', tone: 'good', title: 'Yes — work can start', text: level.n === 2 ? 'All hazards are at Level 2 or below. Keep the controls in place throughout the task.' : 'All hazards are controlled to Level 1.' };

  // the permit: a plain yes / no, why, and (for the conditional yes) who authorised it
  const yes = verdict.key === 'ok' || verdict.key === 'cond';
  const auth = verdict.key === 'cond' && plan.permit && plan.permit.authorisedAt ? plan.permit : null;
  const permit = {
    answer: verdict.key === 'none' ? null : yes ? 'yes' : 'no',
    conditional: verdict.key === 'cond',
    authorised: auth,
    reasons: [
      ...by.blocked.map((h) => ({ hazard: h.name, kind: 'blocked', text: 'High energy (STKY) without a direct control' })),
      ...by.more.map((h) => ({ hazard: h.name, kind: 'more', text: 'still above the start threshold' })),
      ...by.alt.map((h) => ({ hazard: h.name, kind: 'alt', text: `no direct control — relies on ${indirectTicked(h)} indirect controls` })),
      ...by.high.map((h) => ({ hazard: h.name, kind: 'high', text: 'direct control in place, residual risk still above the start threshold' })),
    ],
  };
  return {
    hazards: hazards.length, dismissed, initial, residual, worst, level, uncontrolled, overThreshold,
    ticked: controls.filter((c) => c.checked).length, controls: controls.length,
    reduction: initial ? Math.round((1 - residual / initial) * 100) : 0,
    authorised: yes, verdict, permit,
  };
}

// Short label of the permit, for pills and lists.
export const permitLabel = (s) => (s.verdict.key === 'ok' ? 'Yes' : s.verdict.key === 'cond' ? 'Yes — with conditions' : s.verdict.key === 'none' ? 'Draft' : 'No');

// --- plan construction ------------------------------------------------------------
const ENERGY_IDS = ['gravity', 'motion', 'mechanical', 'electrical', 'pressure', 'sound', 'biological', 'chemical', 'temperature', 'radiation'];

export function newPlan() {
  const now = new Date().toISOString();
  return { id: uid('risk'), site: { name: '', city: '', equipment: '' }, activity: '', frequency: '', zone: '', photoIds: [], steps: [], analysis: null, permit: null, createdAt: now, updatedAt: now };
}

const mkControl = (c) => ({
  id: uid('ctl'), text: String(c.text || '').trim(),
  hierarchy: CONTROL_FACTOR[c.hierarchy] ? c.hierarchy : 'administrative',
  direct: !!c.direct, seenInPhoto: !!c.seenInPhoto, checked: !!c.checked, custom: !!c.custom,
});
const mkHazard = (h) => {
  const severity = SEVERITY_RISK[h.severity] ? h.severity : 'medium';
  return {
    id: uid('haz'), name: String(h.name || '').trim(),
    energy: ENERGY_IDS.includes(h.energy) ? h.energy : 'mechanical',
    highEnergy: !!h.highEnergy, severity, risk: SEVERITY_RISK[severity],
    controls: (h.controls || []).filter((c) => c && c.text).map(mkControl),
  };
};
// Turn the model's (or the rule library's) raw output into plan steps.
export function buildSteps(rawSteps) {
  return (rawSteps || []).filter((s) => s && (s.hazards || []).length).map((s) => ({
    id: uid('step'), title: String(s.title || 'Step').trim(), hazards: s.hazards.map(mkHazard),
  }));
}

// --- built-in rule library (used when the AI service is not available) --------------
const C = (text, hierarchy, direct = false) => ({ text, hierarchy, direct });
const LIB = {
  fall: { name: 'Fall from height', energy: 'gravity', highEnergy: true, severity: 'critical', controls: [
    C('Attach the fall-arrest lanyard to a certified anchor before any exposure', 'ppe', true),
    C('Raise and secure the balustrade or guardrail', 'engineering', true),
    C('Inspect ladder, hatch and contact points before use', 'administrative'),
    C('Maintain three-point contact while climbing', 'administrative')] },
  fallPit: { name: 'Fall into the pit from the landing', energy: 'gravity', highEnergy: true, severity: 'high', controls: [
    C('Barrier the open landing entrance', 'engineering', true),
    C('Use the fixed pit ladder with three-point contact', 'administrative'),
    C('Provide adequate lighting before entering', 'engineering')] },
  dropped: { name: 'Falling objects onto people below', energy: 'gravity', highEnergy: false, severity: 'high', controls: [
    C('Barricade the area below the work position', 'engineering', true),
    C('Secure tools and materials with lanyards or a closed bag', 'administrative'),
    C('Wear a hard hat in and below the work area', 'ppe')] },
  carMove: { name: 'Unexpected movement of the car or counterweight', energy: 'motion', highEnergy: true, severity: 'critical', controls: [
    C('Engage the stop switch and take exclusive inspection control', 'engineering', true),
    C('Engage the mechanical blocking device against movement', 'engineering', true),
    C('Confirm verbally that nobody else will operate the lift', 'administrative'),
    C('Keep the whole body inside the safe envelope during travel', 'administrative')] },
  electric: { name: 'Electric shock or arc flash', energy: 'electrical', highEnergy: true, severity: 'critical', controls: [
    C('Isolate at the main switch and apply a personal lock and tag', 'engineering', true),
    C('Prove dead with a tested voltage indicator on every supply', 'engineering', true),
    C('Check the unit-specific list for secondary supplies (lighting, building interface)', 'administrative'),
    C('Wear insulated gloves and eye protection while proving dead', 'ppe')] },
  stored: { name: 'Stored mechanical or hydraulic energy released', energy: 'pressure', highEnergy: true, severity: 'high', controls: [
    C('Block, restrain or land the car and counterweight before loosening anything', 'engineering', true),
    C('Release spring tension or residual pressure and verify at the gauge', 'engineering', true),
    C('Follow the manufacturer procedure for this component', 'administrative')] },
  rotating: { name: 'Contact with rotating machinery (sheave, ropes, drive)', energy: 'mechanical', highEnergy: true, severity: 'critical', controls: [
    C('Keep fixed guards in place; refit before any powered movement', 'engineering', true),
    C('Lock out the drive before hands enter the danger zone', 'engineering', true),
    C('No loose clothing, lanyards or gloves near rotating parts', 'administrative')] },
  pinch: { name: 'Pinch or crush of hands at moving parts', energy: 'mechanical', highEnergy: false, severity: 'high', controls: [
    C('Isolate the movement while hands are in the gap', 'engineering', true),
    C('Keep hands out of the closing path; say "hands clear" before each movement', 'administrative'),
    C('Use the correct size hand tools', 'administrative'),
    C('Wear close-fitting work gloves', 'ppe')] },
  load: { name: 'Suspended or shifting load', energy: 'gravity', highEnergy: true, severity: 'critical', controls: [
    C('Use certified, in-date lifting equipment rated for the load', 'engineering', true),
    C('Set and hold an exclusion zone — nobody under the load', 'engineering', true),
    C('Use a tag line and a banksman with radio contact', 'administrative')] },
  slip: { name: 'Slip or trip in the access route or work area', energy: 'gravity', highEnergy: false, severity: 'low', controls: [
    C('Clear tools, bags and loose material from walkways', 'administrative'),
    C('Clean up oil or water before starting', 'administrative'),
    C('Wear slip-resistant safety footwear', 'ppe')] },
  lighting: { name: 'Poor lighting or congested work area', energy: 'gravity', highEnergy: false, severity: 'low', controls: [
    C('Provide portable lighting rated for the location', 'engineering'),
    C('Keep panels, exits and escape routes clear', 'administrative')] },
  public: { name: 'Members of the public entering the work area', energy: 'motion', highEnergy: false, severity: 'high', controls: [
    C('Install rigid barriers and signs at every entrance', 'engineering', true),
    C('Keep the equipment locked out of public service', 'engineering', true),
    C('Never leave an open step band or pit unattended', 'administrative')] },
  restart: { name: 'Unexpected start-up during testing', energy: 'motion', highEnergy: true, severity: 'critical', controls: [
    C('Refit guards and verify interlocks before energising', 'engineering', true),
    C('Head count: everyone clear of moving parts and confirmed aloud', 'administrative'),
    C('Locks removed only by the person who applied them', 'administrative'),
    C('Test from a position clear of moving equipment', 'administrative')] },
  handling: { name: 'Manual handling of heavy or awkward parts', energy: 'gravity', highEnergy: false, severity: 'medium', controls: [
    C('Use a lifting aid or two-person lift above 25 kg', 'engineering'),
    C('Plan the carry route and set-down point first', 'administrative'),
    C('Wear gloves and safety footwear', 'ppe')] },
};

const has = (t, ...words) => words.some((w) => t.includes(w));

// A reasonable plan from keywords alone. It cannot look at the photo.
export function rulesPlan({ activity = '', zone = '' }) {
  const t = (activity + ' ' + zone).toLowerCase();
  const carTop = has(t, 'car top', 'car roof', 'car_top', 'techo', 'top of car');
  const pit = has(t, 'pit', 'foso');
  const esc = has(t, 'escalator', 'escalera mec', 'moving walk');
  const height = carTop || has(t, 'ladder', 'hatch', 'height', 'altura', 'scaffold', 'andamio', 'escalera de mano');

  const access = [];
  if (esc) access.push(LIB.public);
  if (height) access.push(LIB.fall, LIB.dropped);
  if (pit) access.push(LIB.fallPit);
  if (carTop || pit || has(t, 'shaft', 'hoistway', 'hueco')) access.push(LIB.carMove);
  access.push(LIB.slip);

  const task = [];
  if (has(t, 'brake', 'freno')) task.push(LIB.pinch, LIB.stored);
  if (has(t, 'rope', 'cable', 'hoist', 'lifting', 'izad', 'rigging')) task.push(LIB.load, LIB.pinch);
  if (has(t, 'electric', 'eléctric', 'controller', 'board', 'cuadro', 'wiring', 'drive')) task.push(LIB.electric);
  if (has(t, 'door', 'puerta')) task.push(LIB.pinch);
  if (has(t, 'chain', 'cadena', 'sheave', 'polea', 'motor', 'machine', 'máquina', 'lubric')) task.push(LIB.rotating);
  if (has(t, 'clean', 'limpi', 'replace', 'cambi', 'install', 'instal')) task.push(LIB.handling);
  if (!task.length) task.push(LIB.rotating, LIB.handling);

  const uniq = (list) => [...new Set(list)];
  return {
    summary: 'Plan generated from the built-in rule library using keywords in the description. Review every step against the actual work area.',
    photoObservations: [],
    steps: [
      { title: 'Access the work area', hazards: uniq(access).slice(0, 3) },
      { title: 'Isolate energy and secure the equipment', hazards: uniq([LIB.electric, esc ? LIB.rotating : LIB.stored]) },
      { title: 'Carry out the task', hazards: uniq(task).slice(0, 3) },
      { title: 'Test and return to service', hazards: [LIB.restart, LIB.lighting] },
    ],
  };
}

// --- sample plans for the demo data set ---------------------------------------------
// tick(plan, fn): mark controls as in place according to fn(control, hazard).
function sample(site, activity, zone, frequency, daysAgo, pick) {
  const p = newPlan();
  p.site = site;
  const when = new Date(Date.now() - daysAgo * 86400000).toISOString();
  p.activity = activity; p.zone = zone; p.frequency = frequency; p.createdAt = when; p.updatedAt = when;
  const raw = rulesPlan({ activity, zone });
  p.steps = buildSteps(raw.steps);
  p.analysis = { source: 'sample', model: null, at: when, summary: raw.summary, photoObservations: [] };
  for (const s of p.steps) for (const h of s.hazards) h.controls.forEach((c, i) => { c.checked = pick(c, h, i); });
  return p;
}
export function samplePlans() {
  return [
    sample({ name: 'Residencial Gran Vía 21', city: 'Madrid', equipment: 'EQ204417' }, 'Access the machine room through the roof hatch and ladder, then inspect and adjust the brake on the traction machine. Annual maintenance, two technicians.', 'machine_room', 'Once a year', 1, () => true),
    sample({ name: 'Torre Alexanderplatz 3', city: 'Berlin', equipment: 'EQ208830' }, 'Service the door operator from the car top on an MRL lift: clean the track, check belt tension and travel on inspection to check each landing door lock.', 'car_top', 'Monthly', 3, (c, h, i) => c.direct ? i === 0 : i < 3),
    sample({ name: 'Centro Commerciale Via Torino 14', city: 'Milano', equipment: 'EQ201902' }, 'Remove three steps at the lower landing of the escalator and lubricate the step chain before the shopping centre opens.', 'escalator', 'Quarterly', 6, () => false),
  ];
}
