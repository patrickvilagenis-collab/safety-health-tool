// ai.js — AI risk analysis for the Safe Work Plan module.
// Sends the activity description (free text) plus optional work-area photos to
// Claude (vision) and returns a structured plan: steps → hazards (Energy-Based
// Safety) → safeguards classified as direct / indirect controls.
//
// Configuration (environment):
//   ANTHROPIC_API_KEY   required to enable the feature
//   ANTHROPIC_MODEL     optional model override (default: claude-opus-5-5)

const Anthropic = require('@anthropic-ai/sdk');
const { z } = require('zod');
const { zodOutputFormat } = require('@anthropic-ai/sdk/helpers/zod');

const MODEL = process.env.ANTHROPIC_MODEL || 'claude-opus-5-5';
const ENERGIES = ['gravity', 'motion', 'mechanical', 'electrical', 'pressure', 'sound', 'biological', 'chemical', 'temperature', 'radiation'];
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
const MAX_IMAGES = 4;
const MAX_IMAGE_B64 = 7 * 1024 * 1024; // ~5 MB of image data per photo

const Control = z.object({
  text: z.string().describe('One concrete, verifiable safeguard, imperative mood, max ~18 words'),
  hierarchy: z.enum(['engineering', 'administrative', 'ppe']),
  direct: z.boolean().describe('true only for a DIRECT control as defined in the instructions'),
  seenInPhoto: z.boolean().describe('true only if this safeguard is clearly visible as already in place in a photo'),
});
const Hazard = z.object({
  name: z.string().describe('Short hazard statement, e.g. "Unexpected car movement while on the car roof"'),
  energy: z.enum(ENERGIES),
  highEnergy: z.boolean().describe('true when the energy can cause a fatality or life-altering injury (SIF potential)'),
  severity: z.enum(['low', 'medium', 'high', 'critical']),
  controls: z.array(Control),
});
const Step = z.object({ title: z.string(), hazards: z.array(Hazard) });
const Plan = z.object({
  summary: z.string().describe('Two sentences: what the job is and where the main risk lies'),
  photoObservations: z.array(z.string()).describe('Safety-relevant facts actually visible in the photos; empty when no photo was provided'),
  steps: z.array(Step),
});

const SYSTEM = `You are a senior field-safety specialist for a lift and escalator company (installation, maintenance, modernisation). You prepare a Safe Work Plan before a technician starts a job, using Energy-Based Safety (EBS).

You receive a free-text description of the activity and, usually, one or more photos of the actual work area (car roof, machine room, pit, shaft, escalator truss, landing...).

Produce the plan:
1. Break the activity into 4 to 6 job steps in working order, from access to returning the equipment to service.
2. For each step, list the 1 to 3 hazards that matter most. Name the energy source using the EBS hazard wheel: gravity, motion, mechanical, electrical, pressure, sound, biological, chemical, temperature, radiation.
3. Mark highEnergy = true when that energy could kill or cause a life-altering injury (for example: a fall of 2 m or more, a moving car or counterweight, a suspended load, live circuits above 50 V, rotating machinery that can draw a person in, stored hydraulic pressure).
4. Rate severity as the credible worst outcome if nothing is controlled: critical = fatality or life-altering injury; high = serious injury with lost time; medium = medical treatment; low = first aid.
5. For each hazard give 3 to 5 safeguards the technician can tick off on site.

Classify every safeguard:
- hierarchy: engineering (isolation, lockout, blocking, guards, barriers, fixed anchor systems), administrative (procedures, inspections, communication, signage, permits), or ppe.
- direct = true only if the safeguard meets all three tests: it is specifically targeted at the high-energy source; it effectively mitigates the exposure when installed, verified and used properly; and it still works if the person makes an unintentional mistake. Lockout with a verified dead test, mechanical blocking of the car or counterweight, an engaged stop switch with exclusive inspection control, fixed guards, rigid barricades, and a fall-arrest system on a certified anchor are direct controls. Training, briefings, signs, inspections, staying alert, hard hats, gloves and glasses are indirect.
- Every highEnergy hazard must include at least one direct control, because work on a high-energy hazard may only start with a direct control in place.

Photos: report only what is actually visible and relevant to safety (missing guards, unprotected edges, poor housekeeping, damaged equipment, lighting, access, signage, and also good practice that is visibly in place). Do not guess at what is outside the frame. Let what you see change the plan: add hazards the text did not mention, and set seenInPhoto = true on a safeguard only when the photo clearly shows it already in place. If there is no photo, return an empty photoObservations list.

Write for a technician on site: short, concrete, verifiable statements. Write in the same language as the activity description.`;

let _client = null;
function client() {
  if (!_client) _client = new Anthropic({ timeout: 120_000, maxRetries: 1 });
  return _client;
}

function enabled() { return !!(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN); }
function status() { return { enabled: enabled(), model: enabled() ? MODEL : null }; }

class InputError extends Error {}

// data URL → image content block
function imageBlock(dataURL) {
  const m = /^data:([a-z0-9.+/-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(String(dataURL || ''));
  if (!m) throw new InputError('Each photo must be a base64 data URL.');
  const mediaType = m[1].toLowerCase();
  if (!IMAGE_TYPES.includes(mediaType)) throw new InputError('Unsupported photo type: ' + mediaType);
  const data = m[2].replace(/\s+/g, '');
  if (data.length > MAX_IMAGE_B64) throw new InputError('A photo is too large; retake it at a lower resolution.');
  return { type: 'image', source: { type: 'base64', media_type: mediaType, data } };
}

async function analyseRisk({ activity, frequency, zone, images }) {
  const text = String(activity || '').trim();
  if (text.length < 10) throw new InputError('Describe the activity in at least a sentence.');
  if (text.length > 6000) throw new InputError('The activity description is too long.');
  const photos = (Array.isArray(images) ? images : []).slice(0, MAX_IMAGES).map(imageBlock);

  const brief = [
    'Activity description:', text, '',
    frequency ? 'Frequency: ' + String(frequency).slice(0, 80) : '',
    zone ? 'Work area stated by the technician: ' + String(zone).slice(0, 80) : '',
    photos.length ? `${photos.length} photo(s) of the work area are attached above.` : 'No photo was provided.',
  ].filter((l) => l !== '').join('\n');

  const response = await client().messages.parse({
    model: MODEL,
    max_tokens: 16000,
    system: SYSTEM,
    messages: [{ role: 'user', content: [...photos, { type: 'text', text: brief }] }],
    output_config: { format: zodOutputFormat(Plan) },
  });

  if (response.stop_reason === 'refusal') {
    const err = new Error('The model declined to analyse this request.');
    err.code = 'refusal';
    throw err;
  }
  if (!response.parsed_output) {
    const err = new Error(response.stop_reason === 'max_tokens' ? 'The analysis was cut off; shorten the description.' : 'The model returned no usable plan.');
    err.code = 'no_output';
    throw err;
  }
  return { plan: response.parsed_output, model: response.model, usage: { input: response.usage.input_tokens, output: response.usage.output_tokens } };
}

module.exports = { status, enabled, analyseRisk, InputError, Anthropic, MODEL };
