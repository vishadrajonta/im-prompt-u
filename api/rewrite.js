import { xai } from '../lib/xai.js';
import { FAST_MODEL, MAIN_MODEL, PRO_SPEC_TIMEOUT_MS } from '../lib/config.js';
import { readText } from '../lib/files.js';
import { checkRequest, userMessage } from '../lib/checks.js';
import { sectionsFor, sectionsText } from '../lib/sections.js';
import { checkNumbers } from '../lib/check-numbers.js';
import { notesBlock, notesText } from '../lib/prompt-files.js';
import { stripNotes } from '../lib/strip-notes.js';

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

// Pro: rules, notes, then the F1 spec as a style example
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

export default async function handler(req, res) {
  const problem = checkRequest(req);
  if (problem) return res.status(problem.status).json({ error: problem.error });

  const { prompt, tier = 'standard', answers = [] } = req.body;
  const notes = notesBlock();
  const clean = (text) => stripNotes(text, notesText());
  const start = Date.now();

  try {
    if (tier === 'pro') {
      const { data, tokens } = await xai.chat({ model: MAIN_MODEL, system: proSystem(notes), user: userMessage(prompt, answers), schema: notesSchema('pro', true), maxTokens: 32000, timeoutMs: PRO_SPEC_TIMEOUT_MS });
      const invented = checkNumbers(data.prompt, [prompt, ...answers.map((a) => a.answer)]);
      return res.status(200).json({ prompt: clean(data.prompt), added: data.added, open: data.open, invented, model: MAIN_MODEL, ms: Date.now() - start, tokens });
    }

    // Rage Prompt: rules, notes, section ids. Long output, so the main model and the Pro time limit.
    if (tier === 'rage') {
      const system = [readText('prompts', 'rage-write.md'), notes, sectionsText('rage')].join('\n\n');
      const { data, tokens } = await xai.chat({ model: MAIN_MODEL, system, user: userMessage(prompt, answers), schema: notesSchema('rage', true), maxTokens: 32000, timeoutMs: PRO_SPEC_TIMEOUT_MS });
      const invented = checkNumbers(data.prompt, [prompt, ...answers.map((a) => a.answer)]);
      return res.status(200).json({ prompt: clean(data.prompt), added: data.added, open: data.open, invented, model: MAIN_MODEL, ms: Date.now() - start, tokens });
    }

    // Standard
    const system = [readText('prompts', 'standard-rewrite.md'), notes, sectionsText('standard')].join('\n\n');
    const { data } = await xai.chat({ model: FAST_MODEL, system, user: userMessage(prompt, answers), schema: notesSchema('standard', false), maxTokens: 8000 });
    return res.status(200).json({ prompt: clean(data.prompt), added: data.added, model: FAST_MODEL, ms: Date.now() - start });
  } catch (err) {
    if (err.name === 'TimeoutError') return res.status(504).json({ error: 'Grok took too long to build the spec. Try again.' });
    // no retry, and never log the prompt or the key
    return res.status(502).json({ error: 'Grok did not answer. Try again.' });
  }
}
