import { xai } from '../lib/xai.js';
import { FAST_MODEL } from '../lib/config.js';
import { readText } from '../lib/files.js';
import { checkRequest, userMessage } from '../lib/checks.js';
import { SECTIONS, sectionsText } from '../lib/sections.js';

const basicSchema = {
  type: 'object',
  properties: { prompt: { type: 'string' } },
  required: ['prompt'],
};

const standardSchema = {
  type: 'object',
  properties: {
    prompt: { type: 'string' },
    added: {
      type: 'array',
      items: {
        type: 'object',
        properties: { section: { type: 'string', enum: Object.keys(SECTIONS) }, note: { type: 'string' } },
        required: ['section', 'note'],
      },
    },
  },
  required: ['prompt', 'added'],
};

export default async function handler(req, res) {
  const problem = checkRequest(req);
  if (problem) return res.status(problem.status).json({ error: problem.error });

  const { prompt, tier = 'basic', answers = [] } = req.body;
  const notes = readText('prompts', 'notes.md');
  const start = Date.now();

  try {
    if (tier === 'standard') {
      const system = [readText('prompts', 'standard-rewrite.md'), notes, sectionsText()].join('\n\n');
      const { data } = await xai.chat({ model: FAST_MODEL, system, user: userMessage(prompt, answers), schema: standardSchema, maxTokens: 8000 });
      return res.status(200).json({ prompt: data.prompt, added: data.added, model: FAST_MODEL, ms: Date.now() - start });
    }

    // Basic
    const system = readText('prompts', 'basic.md') + '\n\n' + notes;
    const { data } = await xai.chat({ model: FAST_MODEL, system, user: userMessage(prompt), schema: basicSchema, maxTokens: 8000 });
    return res.status(200).json({ prompt: data.prompt, model: FAST_MODEL, ms: Date.now() - start });
  } catch {
    // no retry, and never log the prompt or the key
    return res.status(502).json({ error: 'Grok did not answer. Try again.' });
  }
}
