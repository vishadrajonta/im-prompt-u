import { xai } from '../lib/xai.js';
import { FAST_MODEL, MAIN_MODEL, PRO_SPEC_TIMEOUT_MS } from '../lib/config.js';
import { readText } from '../lib/files.js';
import { checkRequest, userMessage } from '../lib/checks.js';
import { sectionsFor, sectionsText } from '../lib/sections.js';
import { notesBlock, notesText } from '../lib/prompt-files.js';
import { stripNotes } from '../lib/strip-notes.js';

// The JSON shape that Grok must return: the written text, the "added" notes,
// and (Pro and Rage Prompt only) the open gaps.
function notesSchema(tier, withOpen) {
  const properties = {
    prompt: { type: 'string' },
    added: {
      type: 'array',
      items: {
        type: 'object',
        properties: { section: { type: 'string', enum: Object.keys(sectionsFor(tier)) }, note: { type: 'string' } },
        required: ['section', 'note'],
      },
    },
  };
  if (withOpen) properties.open = { type: 'array', items: { type: 'string' } };
  return { type: 'object', properties, required: Object.keys(properties) };
}

// Pro: rules, notes, section ids, then the F1 spec as a style example.
// The rule against made-up numbers is in prompts/pro-write.md.
function proSystem(notes) {
  const example = readText('examples', 'pro-example.txt');
  return [
    readText('prompts', 'pro-write.md'),
    notes,
    sectionsText('pro'),
    'The example below shows the style only, not the content. Do not copy its lines, numbers or names.',
    `<example>\n${example}\n</example>`,
  ].join('\n\n');
}

// Standard and Rage Prompt: rules, notes, section ids.
function plainSystem(rules, tier, notes) {
  return [readText('prompts', rules), notes, sectionsText(tier)].join('\n\n');
}

// One entry per tier, for the build step. Pro and Rage Prompt ("spec" tiers) use the main
// model, a long output, a 2-minute limit, and return open gaps and token counts.
// Standard uses the fast model, has no time limit and returns only the prompt and notes.
const TIERS = {
  standard: { model: FAST_MODEL, spec: false, maxTokens: 8000, timeoutMs: undefined, system: (notes) => plainSystem('standard-rewrite.md', 'standard', notes) },
  pro: { model: MAIN_MODEL, spec: true, maxTokens: 32000, timeoutMs: PRO_SPEC_TIMEOUT_MS, system: proSystem },
  rage: { model: MAIN_MODEL, spec: true, maxTokens: 32000, timeoutMs: PRO_SPEC_TIMEOUT_MS, system: (notes) => plainSystem('rage-write.md', 'rage', notes) },
};

export default async function handler(req, res) {
  // passcode, method and prompt length checks, shared by every /api function
  const problem = checkRequest(req);
  if (problem) return res.status(problem.status).json({ error: problem.error });

  const { prompt, answers = [] } = req.body;
  // same fallback as api/questions.js: an unknown or missing tier becomes Standard
  const tierName = req.body.tier in TIERS ? req.body.tier : 'standard';
  const tier = TIERS[tierName];
  const start = Date.now();

  try {
    const { data, tokens } = await xai.chat({
      model: tier.model,
      system: tier.system(notesBlock()),
      user: userMessage(prompt, answers), // prompt and answers, wrapped in tags
      schema: notesSchema(tierName, tier.spec),
      maxTokens: tier.maxTokens,
      timeoutMs: tier.timeoutMs,
    });
    // stripNotes removes prompting notes that Grok copied into the result
    const result = { prompt: stripNotes(data.prompt, notesText()), added: data.added };
    if (tier.spec) Object.assign(result, { open: data.open, tokens });
    return res.status(200).json({ ...result, model: tier.model, ms: Date.now() - start });
  } catch (err) {
    if (err.name === 'TimeoutError') return res.status(504).json({ error: 'Grok took too long to build the spec. Try again.' });
    // no retry, and never log the prompt or the key
    return res.status(502).json({ error: 'Grok did not answer. Try again.' });
  }
}
