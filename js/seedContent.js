// seedContent.js — rich, realistic sample content for the demo / role-play.
// Keeps the data structures identical to the app; only the *content* is upgraded
// so visits, accidents and OLEs read like real field records, not placeholders.
//
// Everything here is fictional but domain-accurate (Schindler lift/escalator
// field operations). Used by store.js seed functions.

// ---------------------------------------------------------------------------
// 1) Visit checklist — realistic "variability" remarks, chosen by section theme
// ---------------------------------------------------------------------------
// Keyed by a keyword found in the section title; each remark describes a concrete
// deviation AND what was done about it on site.
const REMARKS_BY_THEME = {
  'fall protection': [
    'Technician used a single lanyard on the car roof; a double (100% tie-off) lanyard is required for the transit move past the governor rope. Second lanyard issued from the van and re-briefed on site.',
    'Anchor point on this car-top type was not obvious and the technician clipped to the toe-guard bracket. Correct certified anchor identified together; sticker to be added to the car-top plate.',
    'Harness leg straps loose (two fingers of slack beyond the limit). Re-adjusted and fit checked before continuing.',
  ],
  'loto': [
    'Main switch was off but not locked; padlock and personal tag were in the van, not on the switch. Technician retrieved his personal lock and applied it before resuming.',
    'Only one of the two energy sources (mains) was isolated; the car-light circuit from a separate supply was still live. Both isolated and verified dead before work.',
    'No "dead test" performed after isolation — technician relied on the switch position only. Voltage tester used to confirm absence of voltage; step added back into the routine.',
  ],
  'electrical': [
    'Temporary jumper left on the door-zone contact from a previous fault diagnosis. Removed and logged; crew reminded jumpers must be removed and recorded the same day.',
    'Controller cabinet worked on with the door open and no insulating mat underfoot. Mat placed; reminded of the live-work rule for this panel.',
  ],
  'mechanical': [
    'Mechanical stopping device (Wurtec block) available in the van but not engaged before accessing the car roof. Engaged before the technician stepped on; confirmed seated.',
    'Rotating sheave guard removed for inspection and not refitted before the test run. Guard refitted before energising.',
  ],
  'hoisting': [
    'Rigging sling showed frayed strands near the eye and was past its inspection date. Taken out of service and quarantined; replacement sling used.',
    'Load path passed over the open pit with a colleague working below. Work re-sequenced so nobody was under the suspended load; exclusion zone marked.',
  ],
  'jumpers': [
    'Two jumpers in use and only one recorded on the jumper log. Both entered on the log with reason and expected removal time.',
    'Jumper on the safety-circuit chain used to "keep the car running"; this is not permitted. Removed immediately and fault raised properly.',
  ],
  'ppe': [
    'Safety glasses pushed up on the helmet while drilling the fixing holes. Put back on; reminded of the eye-protection rule for drilling overhead.',
    'Cut-resistant gloves not worn while handling the sheet-metal screen panels; one small nick already on the thumb. Gloves issued and worn.',
  ],
  'documentation': [
    'Method statement on the tablet was the previous revision; the current MOD procedure was not downloaded. Synced the latest revision before starting.',
    'Lift logbook not signed off for the last two maintenance visits. Flagged to the branch; technician completed today\'s entry in full.',
  ],
  'training': [
    'Technician had not yet completed the refreshed working-at-height module that became mandatory last quarter. Paired with a qualified colleague for the roof work; training booked.',
  ],
  'cleanliness': [
    'Packaging and off-cuts from the new door panels left on the landing, partly blocking the escape route. Cleared to the waste area before leaving.',
    'Oil-absorbent granules from an earlier spill not swept up in the machine room; slip risk near the controller. Swept and binned.',
  ],
  'order': [
    'Cables and tools spread across the pit floor around the buffer. Tidied and routed so the pit ladder and stop switch stayed clear.',
  ],
  'waste': [
    'Used oil container stored without a lid next to the power unit. Lid fitted and container moved to the designated collection point.',
  ],
  'equipment': [
    'The pit stop-switch guard was cracked and the button stiff to operate. Still functional; replacement part ordered and noted in the logbook.',
    'Portable work light had taped-over damaged insulation on the lead. Removed from service; a serviceable light used instead.',
  ],
  'car': [
    'Car-top inspection control "up" direction ran slightly past the point released — likely a sticking contact. Flagged for adjustment; speed kept to inspection only.',
    'Car-top balustrade could be fitted but was folded down during access. Raised and secured before moving the car.',
  ],
  'hoistway': [
    'Counterweight screen not yet fitted on this new installation while people still access the pit. Temporary barrier placed; screen installation moved up the schedule.',
    'Shaft lighting partly out (two fittings dark) making the pit area poorly lit. Portable light used; permanent fittings to be replaced.',
  ],
  'pit': [
    'Water accumulated in the pit above the buffer base; sump pump not running. Reported to building management; standing water removed before work.',
  ],
  'machine room': [
    'Machine-room door was propped open and unlocked, giving unauthorised access to live equipment. Closed and locked; key control reminded.',
    'Emergency stop in the machine room partially obstructed by stored spares. Spares moved so the stop is clearly reachable.',
  ],
  'quality': [
    'Door-coupler gap set slightly outside tolerance, causing a soft re-open on one floor. Re-adjusted within spec and re-tested.',
  ],
  'default': [
    'Minor deviation from the standard observed and corrected on site with the technician; cause discussed to prevent repetition.',
    'Condition did not match the procedure; adjusted on the spot and a follow-up noted for the branch.',
  ],
};

export function remarkForSection(sectionTitle, rand) {
  const t = (sectionTitle || '').toLowerCase();
  for (const key of Object.keys(REMARKS_BY_THEME)) {
    if (key !== 'default' && t.includes(key)) return rand(REMARKS_BY_THEME[key]);
  }
  return rand(REMARKS_BY_THEME.default);
}

// ---------------------------------------------------------------------------
// 2) EBS energy-row notes, by energy and whether a working control is present
// ---------------------------------------------------------------------------
const EBS_NOTES = {
  gravity: {
    ok: 'Fall-arrest to a certified car-top anchor; mechanical stop block engaged. Barrier verified before access.',
    no: 'Working at height with only a positioning lanyard and no engaged mechanical stop — no effective direct control for the fall/crush path.',
  },
  motion: {
    ok: 'Car on inspection control with exclusive control taken; pit/car-top stop switches engaged on entry.',
    no: 'Car left on normal operation during the intervention; no inspection control or stop device taken before entering the danger zone.',
  },
  electrical: {
    ok: 'Isolated and locked out, dead-tested before contact. Insulating mat in place.',
    no: 'Panel worked on live without lockout or a confirmed dead test; relying on switch position only.',
  },
  mechanical: {
    ok: 'Rotating-part guards in place; coupling/sheave de-energised and secured before work.',
    no: 'Guard removed for access and not refitted; rotating part reachable while energised.',
  },
  pressure: {
    ok: 'Hydraulic line depressurised and locked; residual pressure bled and checked at the gauge.',
    no: 'Hydraulic circuit opened without full depressurisation; residual pressure not verified.',
  },
};
export function ebsNote(energyId, controlled) {
  const e = EBS_NOTES[energyId] || { ok: '', no: '' };
  return controlled ? e.ok : e.no;
}

// ---------------------------------------------------------------------------
// 3) Accident scenarios — full narratives with a coherent causal chain that
//    maps into any RCA methodology (5 Whys / Fishbone / Tripod / TapRooT).
// ---------------------------------------------------------------------------
// factor: { factor, chain:[...drill-down], root, cat (TapRooT), fish (Fishbone) }
const SCENARIOS = {
  he_sif: [
    {
      desc: 'During a modernization job the technician unclipped his fall-arrest lanyard to move past the governor rope on the car roof and stepped across without re-anchoring to the second point. He fell approximately 4 m onto the counterweight buffer. Serious injuries to the pelvis and lower spine.',
      immediate: 'Rescue initiated with the building\'s emergency services; car and shaft isolated and locked out; family and authorities notified; site stood down pending investigation.',
      bodyPart: 'Multiple', nature: 'Fracture', equipmentType: 'Elevator', accidentClass: 'Fall from height',
      energies: ['gravity', 'motion'], highEnergy: true, control: false,
      agent: 'Gravity (fall from the car roof)', target: 'Technician working at height',
      events: ['MOD work scheduled with tight handover date', 'Crew accessed the car roof', 'Lanyard unclipped to transit past the governor rope', 'Technician fell ~4 m to the counterweight buffer'],
      factors: [
        { factor: 'Worked at height without continuous fall-arrest anchorage', chain: ['Single lanyard unclipped to move across the roof', 'No second anchorage used during the transit move'], root: 'Fall-protection (100% tie-off) standard not enforced on MOD sites', cat: 'Procedures', fish: 'Method' },
        { factor: 'Roof-transit hazard not identified in planning', chain: ['Job briefing did not cover moving past the governor rope', 'Anchor points for this car type not marked'], root: 'Pre-task planning did not assess the car-top transit route', cat: 'Management System', fish: 'Measurement' },
        { factor: 'Schedule pressure to finish before building handover', chain: ['Crew rushing the last steps of the shift'], root: 'Planning standard did not allow enough time for the task', cat: 'Work Direction', fish: 'Environment' },
      ],
      barriers: [{ desc: 'Continuous fall-arrest (double lanyard / 100% tie-off)', active: 'Not maintained — lanyard unclipped during transit', precondition: 'Schedule pressure; anchor points not marked', latent: 'Fall-protection standard not enforced in MOD planning' }],
    },
    {
      desc: 'A technician was working in the pit on a hydraulic unit. A colleague at the controller moved the car down to test a valve, unaware the pit was occupied, because the pit stop switch had not been engaged and there was no agreed communication protocol. The car descended onto the technician\'s lower legs before being stopped. Serious crush injuries.',
      immediate: 'Car raised and secured; casualty extracted and taken to hospital; controller locked out; all pit work across the branch paused for a safety stand-down.',
      bodyPart: 'Leg', nature: 'Crush', equipmentType: 'Elevator', accidentClass: 'Crushed by car',
      energies: ['motion', 'gravity'], highEnergy: true, control: false,
      agent: 'Moving car (descending)', target: 'Technician in the pit',
      events: ['Two-person job on one lift', 'Technician entered the pit', 'Pit stop switch not engaged', 'Colleague moved the car from the controller', 'Car descended onto the technician'],
      factors: [
        { factor: 'Pit stop switch not engaged before entry', chain: ['Entry made without taking exclusive control of the car'], root: 'Hoistway-access standard not applied', cat: 'Procedures', fish: 'Method' },
        { factor: 'No agreed communication between pit and controller', chain: ['Colleague did not know the pit was occupied', 'No call-and-confirm protocol in use'], root: 'Two-person working communication rule not defined/briefed', cat: 'Communications', fish: 'People' },
      ],
      barriers: [{ desc: 'Pit stop switch / exclusive control', active: 'Not engaged on entry', precondition: 'No pit-to-controller communication protocol', latent: 'Hoistway-access standard not enforced' }],
    },
  ],
  serious_near_miss: [
    {
      desc: 'While the technician was on the car roof, a colleague on the landing bridged the door-zone contact to test the drive. The car moved about 0.5 m before the colleague released it. The technician was not in a crush point but was within the hoistway envelope; he was unhurt but badly shaken. A potential SIF (pSIF).',
      immediate: 'Work stopped; jumper removed; inspection control taken; both technicians debriefed and the near miss reported the same day.',
      bodyPart: 'None', nature: 'None', equipmentType: 'Elevator', accidentClass: 'Entrapment',
      energies: ['motion'], highEnergy: true, control: false,
      agent: 'Unexpected car movement', target: 'Technician on the car roof',
      events: ['Fault diagnosis in progress', 'Technician on car roof', 'Colleague bridged the door-zone contact', 'Car moved ~0.5 m'],
      factors: [
        { factor: 'Drive tested from the landing while a person was on the car roof', chain: ['Inspection control / exclusive control not taken by the person on the roof', 'No confirmation that the roof was clear before energising'], root: 'Exclusive-control rule for car-top work not applied', cat: 'Procedures', fish: 'Method' },
        { factor: 'Safety contact bridged with a jumper', chain: ['Jumper used as a diagnostic shortcut', 'Jumper not logged'], root: 'Jumper-management discipline weak', cat: 'Quality Control', fish: 'Machine' },
      ],
      barriers: [{ desc: 'Exclusive inspection control held by the person at the hazard', active: 'Not held — drive energised from the landing', precondition: 'Jumper bridging the protective contact', latent: 'Exclusive-control and jumper rules not enforced' }],
    },
    {
      desc: 'A technician leaned from the pit ladder into the shaft to retrieve a dropped tool while the lift was still on normal service. The counterweight passed within roughly 0.3 m of his head on the next trip. No contact. The counterweight screen for this new installation had not yet been fitted.',
      immediate: 'Lift taken out of service; pit access barriered; near miss reported; counterweight-screen installation reprioritised across the site.',
      bodyPart: 'None', nature: 'None', equipmentType: 'Elevator', accidentClass: 'Entrapment',
      energies: ['motion', 'gravity'], highEnergy: true, control: false,
      agent: 'Moving counterweight', target: 'Technician reaching into the shaft',
      events: ['Lift on normal service', 'Tool dropped into the shaft', 'Technician leaned in to retrieve it', 'Counterweight passed within ~0.3 m'],
      factors: [
        { factor: 'Reached into a live shaft without taking the lift out of service', chain: ['Urge to quickly grab the tool', 'Lift not switched to inspection / out of service'], root: 'Hoistway-access standard not applied for a "quick" task', cat: 'Human Engineering', fish: 'People' },
        { factor: 'No counterweight screen fitted yet', chain: ['NI sequence left the screen for a later stage while pit access continued'], root: 'Installation sequence allowed pit access before the screen was fitted', cat: 'Management System', fish: 'Environment' },
      ],
      barriers: [{ desc: 'Counterweight screen + lift out of service', active: 'Screen absent; lift still running', precondition: 'Quick-task mindset for retrieving the tool', latent: 'Installation sequence does not protect early pit access' }],
    },
  ],
  sif_exposure: [
    {
      desc: 'To clear a recurring door fault the technician accessed the hoistway and worked from the car roof without applying STOP/recall or engaging a mechanical stopping device. The car stayed on normal operation throughout. No event occurred, but this is a high-energy exposure with no direct control in place.',
      immediate: 'Supervisor stopped the work on discovery; correct access controls applied; exposure logged and used in the next toolbox talk.',
      bodyPart: 'None', nature: 'None', equipmentType: 'Elevator', accidentClass: 'Entrapment',
      energies: ['motion', 'gravity'], highEnergy: true, control: false,
      agent: 'Potential car movement / fall', target: 'Technician on the car roof',
      events: ['Recurring door fault', 'Hoistway accessed', 'No STOP/recall or stop device applied', 'Work done with the car on normal operation'],
      factors: [
        { factor: 'Accessed the hoistway with no direct control applied', chain: ['STOP/recall not used', 'Mechanical stop device not engaged'], root: 'Hoistway-access standard routinely skipped for "quick" fault-clearing', cat: 'Procedures', fish: 'Method' },
        { factor: 'Repeat fault normalised a fast, informal fix', chain: ['Technician had cleared this fault before without incident'], root: 'Normalisation of deviation not challenged by supervision', cat: 'Immediate Supervision', fish: 'People' },
      ],
      barriers: [{ desc: 'STOP/recall + mechanical stop device', active: 'Neither applied', precondition: 'Familiar repeat fault, time pressure', latent: 'Access standard not enforced for short interventions' }],
    },
  ],
  safeguard_worked: [
    {
      desc: 'The car began to drift upward while the technician was on the car roof, but the engaged Wurtec mechanical stop block arrested it within a few centimetres. The technician was unharmed. The direct control performed exactly as intended — a good catch showing the value of the mechanical stop.',
      immediate: 'Technician came down safely; drift cause (a sticking brake) diagnosed and corrected; event shared as a positive example of the control working.',
      bodyPart: 'None', nature: 'None', equipmentType: 'Elevator', accidentClass: 'Crushed by car',
      energies: ['motion'], highEnergy: true, control: true,
      agent: 'Car drift (brake fault)', target: 'Technician on the car roof',
      events: ['Technician on car roof with stop block engaged', 'Brake allowed slight drift', 'Stop block arrested the car within a few cm'],
      factors: [
        { factor: 'Brake allowed the car to drift', chain: ['Brake pad wear/adjustment out of tolerance'], root: 'Brake maintenance interval too long for this duty', cat: 'Equipment / Material', fish: 'Machine' },
        { factor: 'Direct control was correctly in place (positive factor)', chain: ['Mechanical stop block engaged per the access standard'], root: 'Access standard followed — control available and used', cat: 'Procedures', fish: 'Method' },
      ],
      barriers: [{ desc: 'Mechanical stop block (direct control)', active: 'Worked as intended — arrested the car', precondition: 'Brake drift from wear', latent: 'Brake maintenance interval review needed' }],
    },
  ],
  low_energy_sif: [
    {
      desc: 'While adjusting the landing-door coupler on inspection, the technician\'s hand was in the closing path when the panel moved. His index finger was caught between the panel and the frame, causing a fracture. Low-energy mechanism, serious (SIF) injury.',
      immediate: 'First aid given and technician taken for X-ray; task method reviewed before any further door adjustments on site.',
      bodyPart: 'Hand / fingers', nature: 'Fracture', equipmentType: 'Elevator', accidentClass: 'Hit by door',
      energies: ['mechanical'], highEnergy: false, control: false,
      agent: 'Closing door panel', target: 'Technician\'s hand',
      events: ['Door-coupler adjustment on inspection', 'Hand placed in the closing path', 'Panel moved', 'Finger caught between panel and frame'],
      factors: [
        { factor: 'Hand in the line of fire during the adjustment', chain: ['Panel movement not isolated while hands were in the gap'], root: 'No "hands-out-of-closing-path" step in the adjustment method', cat: 'Human Engineering', fish: 'Method' },
        { factor: 'Door drive energised during a manual adjustment', chain: ['Adjustment made with the door able to move'], root: 'Energy-isolation step missing for door-coupler work', cat: 'Procedures', fish: 'Machine' },
      ],
      barriers: [{ desc: 'Isolate door movement / keep hands clear', active: 'Door able to move with hand in the gap', precondition: 'Fiddly adjustment in a tight space', latent: 'Method step for isolating door movement missing' }],
    },
    {
      desc: 'A hydraulic weep left a film of oil on the machine-room floor. The technician slipped while carrying a controller cover and put his hand out to break the fall, fracturing his wrist.',
      immediate: 'Spill cleaned and contained; first aid and hospital referral; weep source repaired; floor anti-slip reviewed.',
      bodyPart: 'Hand / fingers', nature: 'Fracture', equipmentType: 'Elevator', accidentClass: 'Malfunction',
      energies: ['gravity'], highEnergy: false, control: false,
      agent: 'Slip on oil', target: 'Technician on foot',
      events: ['Hydraulic weep onto the floor', 'Oil film not cleaned', 'Technician slipped while carrying a cover'],
      factors: [
        { factor: 'Oil film on the floor not cleaned before work', chain: ['Weep noted earlier but not dealt with'], root: 'Housekeeping / spill-response discipline weak in the machine room', cat: 'Work Direction', fish: 'Environment' },
        { factor: 'Carried a cover with both hands across the wet area', chain: ['No clear walking route kept dry'], root: 'Task layout did not keep a clean, dry path', cat: 'Human Engineering', fish: 'People' },
      ],
      barriers: [{ desc: 'Clean/contain spills; keep a dry walking route', active: 'Oil left on the floor', precondition: 'Known weep not repaired', latent: 'Spill-response standard not applied' }],
    },
  ],
  low_severity: [
    {
      desc: 'Tooling, a cordless drill and packaging from new door panels were left on the machine-room floor near the controller, creating a trip hazard across the main walkway. Spotted during a routine visit; no injury.',
      immediate: 'Area cleared and tools returned to the van; noted in the logbook; housekeeping reminder at the next toolbox talk.',
      bodyPart: 'None', nature: 'None', equipmentType: 'Elevator', accidentClass: 'Malfunction',
      energies: ['gravity'], highEnergy: false, control: true,
      agent: 'Trip hazard (clutter)', target: 'Anyone entering the machine room',
      events: ['New-panel work in progress', 'Tools and packaging left on the floor', 'Trip hazard across the walkway'],
      factors: [
        { factor: 'Housekeeping not maintained during the job', chain: ['"Tidy at the end" rather than as-you-go'], root: 'As-you-go housekeeping expectation not reinforced', cat: 'Work Direction', fish: 'Environment' },
      ],
      barriers: [{ desc: 'As-you-go housekeeping', active: 'Clutter left during the task', precondition: 'Busy multi-step job', latent: 'Housekeeping expectation not reinforced' }],
    },
    {
      desc: 'A small hydraulic weep was found under the power unit during inspection. It was contained with absorbent and the fitting re-torqued; no slip or injury occurred. Logged for monitoring.',
      immediate: 'Weep contained with absorbent; fitting re-torqued; follow-up check scheduled; logged in the maintenance record.',
      bodyPart: 'None', nature: 'None', equipmentType: 'Elevator', accidentClass: 'Malfunction',
      energies: ['pressure'], highEnergy: false, control: true,
      agent: 'Hydraulic weep', target: 'Machine-room floor / footing',
      events: ['Routine inspection', 'Weep found under the power unit', 'Contained and fitting re-torqued'],
      factors: [
        { factor: 'Fitting slightly under-torqued from the last service', chain: ['Torque not verified at the previous visit'], root: 'Torque-check step not consistently recorded', cat: 'Quality Control', fish: 'Measurement' },
      ],
      barriers: [{ desc: 'Torque verification + leak check at service', active: 'Caught early at inspection', precondition: 'Minor under-torque from last service', latent: 'Torque-check recording not consistent' }],
    },
  ],
};

export function scenarioFor(typeId, rand) {
  const list = SCENARIOS[typeId] || SCENARIOS.low_severity;
  return rand(list);
}

// Build an RCA object for a given methodology from a scenario's causal chain,
// so the investigation always matches the narrative.
export function rcaFromScenario(method, sc) {
  const roots = [...new Set(sc.factors.map((f) => f.root))];
  if (method === 'five_whys') {
    return {
      five_whys: {
        problem: sc.desc,
        branches: sc.factors.map((f) => ({ factor: f.factor, whys: [f.factor, ...f.chain], root: f.root })),
      },
      rootCauses: roots.join('; '),
    };
  }
  if (method === 'fishbone') {
    const causes = { People: [], Method: [], Machine: [], Material: [], Measurement: [], Environment: [] };
    for (const f of sc.factors) (causes[f.fish] || causes.Method).push(f.factor);
    for (const k of Object.keys(causes)) if (!causes[k].length) causes[k] = [''];
    return { fishbone: { effect: sc.desc, causes }, rootCauses: roots.join('; ') };
  }
  if (method === 'tripod') {
    return { tripod: { agent: sc.agent, event: sc.desc, target: sc.target, barriers: sc.barriers }, rootCauses: 'Latent conditions: ' + roots.join('; ') };
  }
  if (method === 'taproot') {
    return {
      taproot: { events: sc.events, factors: sc.factors.map((f) => ({ desc: f.factor, whys: f.chain.length ? [f.chain[0]] : [f.factor], category: f.cat, root: f.root })) },
      rootCauses: roots.join('; '),
    };
  }
  return { rootCauses: '' };
}

// Corrective/preventive actions tied to a scenario's roots (realistic, varied).
const ACTION_TEMPLATES = {
  'Fall-protection': { title: 'Enforce 100% tie-off on MOD car-top work', desc: 'Add a mandatory double-lanyard check to the MOD pre-task brief and mark certified anchor points on each car-top type.' },
  'Pre-task planning': { title: 'Add roof-transit hazard to pre-task planning', desc: 'Update the planning checklist so car-top transit routes and anchor points are identified before the job.' },
  'Planning standard': { title: 'Review planning time allocation for the task', desc: 'Re-baseline the standard time so crews are not pushed to rush the final steps before handover.' },
  'Hoistway-access': { title: 'Reinforce the hoistway-access standard', desc: 'Re-brief STOP/recall and mechanical-stop engagement; add a supervisor spot-check for the next month.' },
  'communication': { title: 'Define a pit-to-controller communication rule', desc: 'Introduce a call-and-confirm protocol for two-person jobs; brief and post at the controller.' },
  'Exclusive-control': { title: 'Enforce exclusive inspection control at the hazard', desc: 'The person at the hazard must hold inspection control before the drive is energised; add to the toolbox talk.' },
  'Jumper': { title: 'Tighten jumper management', desc: 'Jumpers logged on entry with removal time; daily check that none remain; audit at branch level.' },
  'counterweight screen': { title: 'Reprioritise counterweight-screen installation', desc: 'Change the NI sequence so the screen is fitted before any pit access, or barrier the pit until it is.' },
  'Normalisation': { title: 'Challenge normalised shortcuts', desc: 'Use this exposure in the toolbox talk; supervisors to coach against "quick fix" hoistway access.' },
  'Brake maintenance': { title: 'Shorten brake maintenance interval for this duty', desc: 'Review and reduce the brake inspection/adjustment interval; verify on similar units.' },
  'door': { title: 'Add energy-isolation step to door-coupler work', desc: 'Update the door-adjustment method: isolate door movement and keep hands out of the closing path.' },
  'Housekeeping': { title: 'Reinforce as-you-go housekeeping', desc: 'Set the expectation to clear tools and packaging continuously; add a quick end-of-step tidy check.' },
  'spill': { title: 'Reinforce spill response in the machine room', desc: 'Clean and contain weeps immediately; keep a dry walking route; repair the leak source.' },
  'Torque': { title: 'Record torque checks at every service', desc: 'Make the torque verification a recorded step in the service sheet for hydraulic fittings.' },
  'Supervision': { title: 'Close the supervision standard gap', desc: 'Define minimum supervisor coverage for high-risk steps and verify briefings are completed.' },
  'Training': { title: 'Close the training gap', desc: 'Book the outstanding module and pair the technician with a qualified colleague until complete.' },
  'default': { title: 'Correct the root cause and verify', desc: 'Implement the corrective action for the identified root cause and verify effectiveness on similar sites.' },
};
export function actionForRoot(root) {
  const r = (root || '').toLowerCase();
  for (const key of Object.keys(ACTION_TEMPLATES)) {
    if (key !== 'default' && r.includes(key.toLowerCase())) return ACTION_TEMPLATES[key];
  }
  return ACTION_TEMPLATES.default;
}

// ---------------------------------------------------------------------------
// 4) OLE content — realistic steps, findings and survey per task
// ---------------------------------------------------------------------------
export const OLE_CONTENT = {
  'Hoistway access & STOP application': {
    steps: ['Prepare tools & PPE', 'Apply STOP / recall control', 'Attach fall protection', 'Access car roof', 'Perform task', 'Leave hoistway'],
    findings: [
      { d: 'Crew applied STOP but took two attempts to find the recall switch on this controller variant.', fourD: ['different'], var: true, vd: 'Controller layout differs from the fleet standard; the recall switch is in a non-obvious position.', loc: 'Machine room', sev: 'Medium' },
      { d: 'Fall-arrest anchor on the car top was not labelled; technician paused to identify a certified point.', fourD: ['difficult'], var: true, vd: 'Anchor points vary by car type and are not marked, slowing a safety-critical step.', loc: 'Car top', sev: 'High' },
      { d: 'The team used a mechanical stop block as a matter of habit even though it was not written into this job card.', fourD: ['different'], var: true, vd: 'Good practice carried over informally; not yet in the standard for this task.', loc: 'Car top', sev: 'Low' },
    ],
    outside: [
      { d: 'Controller variants across the fleet make a single "recall" instruction unreliable.', fourD: ['dumb'], var: false, sev: 'Medium' },
      { d: 'Anchor-point marking is inconsistent across car types — a systemic gap, not a crew issue.', fourD: ['dangerous'], var: false, sev: 'High' },
    ],
    survey: { rating: '4', learned: 'The access sequence is sound, but two safety-critical steps (recall switch, anchor point) depend on tribal knowledge rather than clear marking.', improve: 'Standardise recall-switch labelling and mark certified anchor points on every car type; add the stop block to the job card.' },
  },
  'Counterweight screen installation': {
    steps: ['Prepare', 'Set up controls', 'Measure & cut panels', 'Fix panels', 'Verify', 'Close out'],
    findings: [
      { d: 'Panels delivered slightly oversize; crew trimmed on site, adding ~40 minutes and sheet-metal handling.', fourD: ['difficult'], var: true, vd: 'Supplier cut list did not match this shaft; on-site trimming is extra, higher-risk handling.', loc: 'Shaft / Pit', sev: 'Medium' },
      { d: 'Pit access continued while the screen was still open on one side.', fourD: ['dangerous'], var: true, vd: 'Sequence allows pit work before the screen is complete — exposure to the counterweight.', loc: 'Shaft / Pit', sev: 'High' },
    ],
    outside: [
      { d: 'NI sequencing lets pit access happen before the counterweight screen is fitted.', fourD: ['dangerous'], var: false, sev: 'High' },
      { d: 'Supplier panel sizing not tied to the actual shaft survey.', fourD: ['dumb'], var: false, sev: 'Medium' },
    ],
    survey: { rating: '3', learned: 'The biggest learning is systemic: the installation sequence exposes the crew to the counterweight before the screen protects them.', improve: 'Fit (or temporarily barrier) the screen before any pit access, and feed shaft survey dimensions to the panel supplier.' },
  },
  'Door panel adjustment': {
    steps: ['Prepare', 'Isolate door movement', 'Adjust coupler', 'Re-test', 'Close out'],
    findings: [
      { d: 'Technician adjusted the coupler with the door able to move and hands near the closing path.', fourD: ['dangerous'], var: true, vd: 'No isolation step; hands in the line of fire during a live adjustment.', loc: 'Landing', sev: 'High' },
      { d: 'Coupler gap tolerance is tight and hard to hit without re-testing several times.', fourD: ['difficult'], var: true, vd: 'The adjustment is fiddly; repeated re-tests add time and door cycles.', loc: 'Landing', sev: 'Low' },
    ],
    outside: [
      { d: 'The method lacks an explicit "isolate door movement / hands clear" step.', fourD: ['dumb', 'dangerous'], var: false, sev: 'High' },
    ],
    survey: { rating: '3', learned: 'The adjustment works but the method has no energy-isolation step, so hands end up in the closing path.', improve: 'Add an isolate-and-keep-hands-clear step to the door-adjustment method and brief it fleet-wide.' },
  },
  'LOTO before electrical work': {
    steps: ['Identify energy sources', 'Isolate', 'Lock & tag', 'Dead-test', 'Perform work', 'Restore'],
    findings: [
      { d: 'A second supply (car light) from a different circuit was almost missed during isolation.', fourD: ['dangerous'], var: true, vd: 'Multiple supplies on this unit; the energy-source list did not flag the second one.', loc: 'Machine room', sev: 'High' },
      { d: 'Personal lock was in the van, not on the switch; technician had to go back for it.', fourD: ['different'], var: true, vd: 'Lock not carried as part of PPE; isolation briefly relied on switch position only.', loc: 'Machine room', sev: 'Medium' },
    ],
    outside: [
      { d: 'Energy-source lists are not unit-specific, so second supplies are easy to miss.', fourD: ['dumb'], var: false, sev: 'High' },
    ],
    survey: { rating: '4', learned: 'LOTO is well understood, but multi-supply units and lock availability are weak points.', improve: 'Create unit-specific energy-source lists and make personal locks part of standard PPE.' },
  },
  'Hoisting the car frame': {
    steps: ['Plan the lift', 'Inspect rigging', 'Set exclusion zone', 'Lift & land', 'Secure', 'Close out'],
    findings: [
      { d: 'One sling was close to its inspection expiry; crew swapped it proactively.', fourD: ['difficult'], var: false, loc: 'Shaft / Pit', sev: 'Medium' },
      { d: 'Initial load path crossed over an occupied pit; the lift was re-sequenced.', fourD: ['dangerous'], var: true, vd: 'Planning did not keep people out from under the suspended load.', loc: 'Shaft / Pit', sev: 'High' },
    ],
    outside: [
      { d: 'Lift plans do not always define an exclusion zone under the load.', fourD: ['dangerous'], var: false, sev: 'High' },
    ],
    survey: { rating: '4', learned: 'Rigging discipline is good; the gap is keeping people out from under the load during the lift.', improve: 'Make a marked exclusion zone a mandatory part of every lift plan.' },
  },
  'Pit cleaning & inspection': {
    steps: ['Access the pit safely', 'Isolate & stop', 'Clean', 'Inspect', 'Report findings', 'Leave pit'],
    findings: [
      { d: 'Standing water above the buffer base; sump pump not running. Reported to building management.', fourD: ['different'], var: true, vd: 'Building-side drainage issue affecting a safe, dry pit.', loc: 'Shaft / Pit', sev: 'Medium' },
      { d: 'Pit stop switch stiff to operate and its guard cracked.', fourD: ['dangerous'], var: true, vd: 'A safety device is degraded; still functional but needs replacement.', loc: 'Shaft / Pit', sev: 'High' },
    ],
    outside: [
      { d: 'Building-side pit drainage issues recur across several sites with no clear escalation path.', fourD: ['dumb'], var: false, sev: 'Medium' },
    ],
    survey: { rating: '3', learned: 'Crews handle the pit work well, but recurring water and degraded stop switches point to maintenance and building-side gaps.', improve: 'Set a clear escalation path for pit drainage and prioritise replacement of degraded pit stop switches.' },
  },
};

export function oleContentFor(task) {
  return OLE_CONTENT[task] || null;
}

// ---------------------------------------------------------------------------
// 5) Mini OLE visits — coherent free-text answers (the open questions)
// ---------------------------------------------------------------------------
export const MINI_OLE_CASES = [
  {
    task: 'Landing-door lock adjustment on a 6-stop MRL lift (EI maintenance).',
    procedure: 'conform', procRemark: '',
    hasVar: true, varRemark: 'The procedure adjusts from the landing; in practice the technician adjusts from the car roof because the lock is easier to reach from above.',
    performed: 'The technician takes inspection control from the car roof, stops level with the lock, checks the engagement depth with a feeler gauge and adjusts the roller. He re-tests from the landing afterwards. The written method assumes two people; he normally works alone and compensates by re-testing each floor twice.',
    fourD: 'DIFFICULT: reaching the lock on the top floor with limited headroom. DIFFERENT: adjusting from the car roof instead of the landing. He solves it by parking the car 40 cm lower and using a short ratchet.',
    repercussion: 'Mixed. Positive for quality (better view of the engagement), negative for efficiency (double re-test) and a safety exposure on the top floor because of the reduced headroom.',
  },
  {
    task: 'Monthly maintenance visit sequence on a hydraulic lift in a residential building.',
    procedure: 'conform', procRemark: '',
    hasVar: true, varRemark: 'The checklist order is machine room → car → pit. The technician starts in the pit because the caretaker is only available first thing to open the basement.',
    performed: 'He inverts the sequence to fit building access, so the oil-level check happens at the end instead of the start. He keeps a personal note to make sure no step is forgotten when the order changes.',
    fourD: 'DUMB: the checklist app forces the standard order, so he ticks items from memory at the end. DIFFERENT: the sequence changes building by building.',
    repercussion: 'Negative for quality of the record (items ticked from memory), neutral for safety. Efficiency improves because he avoids waiting for basement access.',
  },
  {
    task: 'Escalator comb-plate replacement in a shopping centre before opening hours.',
    procedure: 'variability', procRemark: 'The instruction available on site was for the previous comb-plate model; the fixing pattern is different.',
    hasVar: true, varRemark: 'Barriers were placed at the bottom landing only; the top landing was left open because the centre was still closed.',
    performed: 'Two technicians isolate the escalator, remove the damaged segment and fit the new one, checking the tooth mesh with the step. Because the drawing did not match, they used the old segment as a template for the fixing positions.',
    fourD: 'DANGEROUS: the top landing was not barriered while the step band was exposed. DIFFICULT: aligning the teeth without the right drawing.',
    repercussion: 'Negative for safety (unbarriered landing) and for efficiency (about 25 extra minutes). Quality was acceptable after a second alignment check.',
  },
  {
    task: 'Guide-rail alignment on a new installation, floors 3 to 5.',
    procedure: 'conform', procRemark: '',
    hasVar: false, varRemark: '',
    performed: 'The crew works from the installation platform, aligning each bracket with the laser and plumb line, then torques the clips in sequence. They follow the method statement closely and record each measurement.',
    fourD: 'DIFFICULT: holding the rail gauge while torquing at arm\'s length. The crew made a small magnetic holder for the gauge, which works well and is worth sharing.',
    repercussion: 'Positive for quality and efficiency. The magnetic gauge holder is a good practice that other crews could adopt.',
  },
  {
    task: 'Passenger-release drill with the building\'s security staff.',
    procedure: 'conform', procRemark: '',
    hasVar: true, varRemark: 'The release instructions in the machine room are in German only; the security staff on night shift read English and Turkish.',
    performed: 'The technician walks the security team through locating the car, isolating the supply, releasing the brake in steps and opening the landing door with the emergency key. He translates the posted instructions verbally as he goes.',
    fourD: 'DUMB: instructions posted in a language most of the staff cannot read. DANGEROUS: one guard tried to open the landing door before the car was confirmed level.',
    repercussion: 'Negative for safety if the drill were real. A multilingual instruction card would remove the dependency on the technician being present.',
  },
  {
    task: 'Car-top access and inspection run on an MRL lift with a low-headroom shaft.',
    procedure: 'conform', procRemark: '',
    hasVar: true, varRemark: 'The procedure requires the balustrade raised before moving; with this headroom the balustrade cannot be fully raised at the top floor.',
    performed: 'The technician takes inspection control, raises the balustrade and travels up. Two metres below the top he stops, folds the balustrade and continues crouched, relying on the top-of-shaft limit and his own judgement.',
    fourD: 'DANGEROUS: travelling with the balustrade folded near the shaft head. DIFFICULT: working crouched at the top floor.',
    repercussion: 'Negative for safety. This is a design constraint of the shaft, not a behaviour issue, and needs an engineered answer (pre-set stop or refuge marking).',
  },
];

const OPEN_CONCERNS = [
  'Pit access: the ladder is fixed on the hinge side of the door, so you have to lean across the opening to reach it.',
  'The machine room is shared with the building\'s water pumps; the floor is often damp near the controller.',
  'Other trades are still working in the shaft area on this site and storing material on the landings.',
  'The car-top anchor point is not marked, and each technician clips somewhere different.',
  'Headroom at the top floor is very limited for car-top work; the refuge space is tight.',
  'Lighting in the shaft is poor between floors 2 and 4, which makes inspecting the rail brackets slow.',
];
const OPEN_QUALITY = [
  'Deliver the door panels pre-adjusted from the factory; most re-work on site is coupler alignment.',
  'Give us the shaft survey before the material arrives, so brackets and screens are cut to the real dimensions.',
  'A shorter, photo-based checklist for the monthly visit would be filled in more honestly than the long one.',
  'Plan two technicians for the first visit after handover; that is when most adjustment issues appear.',
  'Keep one standard location for the recall switch and label it on every controller variant.',
  'Share good practices between branches; small tools made by crews (gauge holders, lock templates) never leave the site.',
];

// Free-text answer for an open checklist item.
export function openAnswer(itemText, mini, rand) {
  const t = (itemText || '').toLowerCase();
  if (mini) {
    if (t.includes('task observed')) return mini.task;
    if (t.includes('actually performed')) return mini.performed;
    if (t.includes('dangerous')) return mini.fourD;
    if (t.includes('repercussion')) return mini.repercussion;
  }
  if (t.includes('concern')) return rand(OPEN_CONCERNS);
  if (t.includes('quality') || t.includes('improve')) return rand(OPEN_QUALITY);
  return '';
}

// ---------------------------------------------------------------------------
// 6) JHA (pre-task) — complete analyses: steps, hazards, controls, error traps
// ---------------------------------------------------------------------------
// energy: [energyId, dangerZone, highEnergy, directControl, controlType]
export const JHA_CASES = [
  {
    workType: 'Modernization (MOD)',
    steps: [
      { step: 'Isolate and lock out the main supply; dead-test at the controller', zone: 'machine_room', hazard: 'Electric shock; unexpected re-energisation by a third party', control: 'Personal lock and tag on the main switch; voltage tester proved before and after; key kept by the technician', risk: 'Low' },
      { step: 'Land the counterweight on the buffer and secure the car with the mechanical stop', zone: 'shaft_pit', hazard: 'Uncontrolled movement of car or counterweight while ropes are slack', control: 'Counterweight landed and blocked; car held by safety gear and rated chain hoist; nobody in the pit during lowering', risk: 'Medium' },
      { step: 'Remove the old suspension ropes from the car-top hitch', zone: 'car_top', hazard: 'Fall from the car roof; pinch points at the traction sheave; rope whip', control: 'Double lanyard to the certified anchor; balustrade raised; cut-resistant gloves; ropes lowered under control, never dropped', risk: 'Medium' },
      { step: 'Reeve and terminate the new ropes; equalise tension', zone: 'car_top', hazard: 'Manual handling of rope coils; hand entrapment at the sheave groove', control: 'Rope fed from a dispenser on the top landing; two-person handling; sheave guard refitted before any movement', risk: 'Medium' },
      { step: 'Remove blocking, restore supply and test on inspection speed', zone: 'car_top', hazard: 'Unexpected movement while someone is still in the hoistway', control: 'Head count and verbal confirmation; exclusive inspection control from the car roof; stop switch tested first', risk: 'Low' },
    ],
    traps: ['Task-related::Task complexity', 'Task-related::Time pressure', 'Organizational::Resources and staffing'],
    energy: [['gravity', 'shaft_pit', true, true, 'engineering'], ['electrical', 'machine_room', true, true, 'engineering'], ['mechanical', 'car_top', false, true, 'engineering']],
  },
  {
    workType: 'Existing installation / Maintenance (EI)',
    steps: [
      { step: 'Enter the pit: open the landing door with the key and engage the pit stop switch before stepping in', zone: 'shaft_pit', hazard: 'Car moving while a person is in the pit; fall into the pit from the landing', control: 'Stop switch engaged and tested from the landing; door held with the wedge; ladder used three-point contact', risk: 'Medium' },
      { step: 'Inspect buffers, tension pulley and pit equipment', zone: 'shaft_pit', hazard: 'Entanglement at the governor tension pulley; slips on oil or water', control: 'Car on stop; no loose clothing; standing water removed and reported before work', risk: 'Low' },
      { step: 'Clean the pit and remove debris', zone: 'shaft_pit', hazard: 'Sharp objects and broken glass in debris; poor lighting', control: 'Puncture-resistant gloves; portable light; debris lifted in a bucket, not carried on the ladder', risk: 'Low' },
      { step: 'Leave the pit and return the lift to service', zone: 'shaft_pit', hazard: 'Tools left behind; stop switch left engaged or released too early', control: 'Tool count; stop switch released only from the landing after everyone is out', risk: 'Low' },
    ],
    traps: ['Technical::Environment and access', 'Task-related::Repetition / monotony'],
    energy: [['motion', 'shaft_pit', true, true, 'engineering'], ['gravity', 'shaft_pit', false, true, 'administrative']],
  },
  {
    workType: 'Existing installation / Maintenance (EI)',
    steps: [
      { step: 'Barrier both landings and isolate the escalator at the main switch', zone: 'escalator', hazard: 'Members of the public walking onto an open step band; unexpected start', control: 'Rigid barriers and signs at top and bottom; lockout with personal padlock; stop button tested', risk: 'Medium' },
      { step: 'Remove the floor plates and three steps at the lower landing', zone: 'escalator', hazard: 'Manual handling of floor plates (25 kg); fall into the truss opening', control: 'Two-person lift; opening guarded immediately after plate removal; kneeling board used', risk: 'Medium' },
      { step: 'Inspect and lubricate the step chain using the maintenance control', zone: 'escalator', hazard: 'Drawing-in at chain and sprocket; movement while hands are in the truss', control: 'Inching only with the hand-held maintenance control held by the person at the hazard; hands out before every movement, called aloud', risk: 'High' },
      { step: 'Refit steps and floor plates; test run before removing barriers', zone: 'escalator', hazard: 'Step not seated correctly; trapped fingers when seating the plate', control: 'Step seating checked over a full revolution; plate lowered with lifting keys, fingers clear', risk: 'Low' },
    ],
    traps: ['Task-related::Time pressure', 'Individual::Communication barriers', 'Technical::Equipment and tools'],
    energy: [['mechanical', 'escalator', true, true, 'engineering'], ['electrical', 'escalator', false, true, 'engineering']],
  },
  {
    workType: 'New installation (NI)',
    steps: [
      { step: 'Check the lifting beam certificate and inspect chain hoist, slings and shackles', zone: 'shaft_pit', hazard: 'Failure of lifting equipment under load', control: 'Beam certified for the load; every item inspected and in date; damaged slings quarantined', risk: 'Medium' },
      { step: 'Set the exclusion zone in the shaft and on the landings below', zone: 'shaft_pit', hazard: 'People under the suspended load; other trades entering the shaft', control: 'Landings barriered and signed; banksman at the lowest open landing; radio contact', risk: 'Medium' },
      { step: 'Hoist the machine to the headroom and land it on the bedplate', zone: 'shaft_pit', hazard: 'Dropped or swinging load; crushing between machine and structure', control: 'Tag line used; nobody under the load at any time; slow lift with stops to check the load path', risk: 'High' },
      { step: 'Secure the machine and remove the rigging', zone: 'machine_room', hazard: 'Fall from height at the shaft head; pinch points when removing shackles', control: 'Work from the installation platform with harness attached; load fully supported before any shackle is released', risk: 'Medium' },
    ],
    traps: ['Task-related::Task complexity', 'Organizational::Clarity of roles', 'Organizational::Communication & collaboration'],
    energy: [['gravity', 'shaft_pit', true, true, 'engineering'], ['mechanical', 'machine_room', false, true, 'administrative']],
  },
  {
    workType: 'Existing installation / Maintenance (EI)',
    steps: [
      { step: 'Isolate the controller, lock out and prove dead on all supplies', zone: 'machine_room', hazard: 'Electric shock from a second supply (car lighting, building interface)', control: 'Unit-specific energy list checked; both supplies isolated and locked; dead-test on each terminal group', risk: 'Medium' },
      { step: 'Label and disconnect the wiring to the faulty drive board', zone: 'machine_room', hazard: 'Stored energy in the DC link capacitors; wrong reconnection', control: 'Discharge time observed and DC link measured; every connector photographed and labelled', risk: 'Medium' },
      { step: 'Fit the new board and reconnect', zone: 'machine_room', hazard: 'Electrostatic damage; trapped fingers behind the heat sink', control: 'Wrist strap; board handled by the edges; cabinet door secured open', risk: 'Low' },
      { step: 'Restore supply and commission on inspection', zone: 'machine_room', hazard: 'Unexpected car movement during parameter upload', control: 'Car empty and doors locked out; inspection mode only until the upload is verified', risk: 'Low' },
    ],
    traps: ['Technical::Documentation quality', 'Individual::Training and experience level'],
    energy: [['electrical', 'machine_room', true, true, 'engineering'], ['motion', 'machine_room', false, true, 'engineering']],
  },
  {
    workType: 'Existing installation / Maintenance (EI)',
    steps: [
      { step: 'Take inspection control and access the car roof from the landing', zone: 'car_top', hazard: 'Fall into the shaft when stepping across; car moving on normal service', control: 'Stop switch engaged before stepping on; inspection control taken; balustrade raised', risk: 'Medium' },
      { step: 'Service the door operator: clean track, check belt tension and rollers', zone: 'car_top', hazard: 'Hand entrapment in the door drive; unexpected door movement', control: 'Door operator isolated at its switch; hands clear before any powered test, called aloud', risk: 'Medium' },
      { step: 'Travel on inspection to check each landing-door lock', zone: 'car_top', hazard: 'Crushing between car roof and shaft equipment; counterweight passing', control: 'Body kept inside the car-roof envelope; travel on inspection speed only; counterweight screen checked', risk: 'High' },
      { step: 'Leave the car roof and return the lift to normal service', zone: 'car_top', hazard: 'Inspection switch left on; tools left on the roof', control: 'Tool count; switches restored in sequence from the landing', risk: 'Low' },
    ],
    traps: ['Task-related::Repetition / monotony', 'Task-related::Time pressure', 'Technical::Environment and access'],
    energy: [['motion', 'car_top', true, true, 'engineering'], ['gravity', 'car_top', true, true, 'engineering'], ['mechanical', 'car_top', false, false, 'administrative']],
  },
];

// Pre-task readiness deviations (JHA checklist) with what was done about them.
export const JHA_PRETASK_REMARKS = [
  'One crew member arrived after the briefing and had not signed the JHA. Briefed individually and signed before entering the work area.',
  'The rescue plan named a colleague who was on leave. Updated with today\'s crew and the nearest emergency contact.',
  'The permit for work in the shared machine room had expired yesterday. Renewed with building management before starting.',
  'The method statement at the work front was the previous revision. Current revision downloaded and reviewed with the crew.',
];
