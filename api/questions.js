import { xai } from '../lib/xai.js';
import { FAST_MODEL } from '../lib/config.js';
import { readText } from '../lib/files.js';
import { checkRequest, userMessage } from '../lib/checks.js';
import { SECTIONS, sectionsText } from '../lib/sections.js';

const MAX_QUESTIONS = 3;

const schema = {
  type: 'object',
  properties: {
    questions: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          section: { type: 'string', enum: Object.keys(SECTIONS) },
          question: { type: 'string' },
          options: { type: 'array', items: { type: 'string' } },
        },
        required: ['section', 'question', 'options'],
      },
    },
  },
  required: ['questions'],
};

// Keep the first questions, drop unknown sections, give each one an id.
export function cleanQuestions(list, max) {
  return list
    .filter((q) => q.section in SECTIONS)
    .slice(0, max)
    .map((q, i) => ({ id: `q${i + 1}`, section: q.section, question: q.question, options: q.options.slice(0, 4) }));
}

export default async function handler(req, res) {
  const problem = checkRequest(req);
  if (problem) return res.status(problem.status).json({ error: problem.error });

  const system = [readText('prompts', 'standard-questions.md'), readText('prompts', 'notes.md'), sectionsText()].join('\n\n');

  const start = Date.now();
  try {
    const { data } = await xai.chat({ model: FAST_MODEL, system, user: userMessage(req.body.prompt), schema, maxTokens: 2000 });
    return res.status(200).json({ questions: cleanQuestions(data.questions, MAX_QUESTIONS), ms: Date.now() - start });
  } catch {
    return res.status(502).json({ error: 'Grok did not answer. Try again.' });
  }
}
