import { xai } from '../lib/xai.js';
import { FAST_MODEL, MAIN_MODEL, PRO_EFFORT, PRO_QUESTIONS_TIMEOUT_MS, PRO_QUESTIONS_MAX_TOKENS } from '../lib/config.js';
import { readText } from '../lib/files.js';
import { checkRequest, userMessage } from '../lib/checks.js';
import { notesBlock } from '../lib/prompt-files.js';
import { sectionsFor, sectionsText } from '../lib/sections.js';

// Standard: few, quick questions. Pro: a full interview with the main model.
const TIERS = {
  standard: { model: FAST_MODEL, rules: 'standard-questions.md', max: 3, maxOptions: 4, maxTokens: 2000 },
  pro: { model: MAIN_MODEL, rules: 'pro-questions.md', max: 6, maxOptions: 5, maxTokens: PRO_QUESTIONS_MAX_TOKENS },
};

function schemaFor(tier) {
  return {
    type: 'object',
    properties: {
      questions: {
        type: 'array',
        maxItems: TIERS[tier].max,
        items: {
          type: 'object',
          properties: {
            section: { type: 'string', enum: Object.keys(sectionsFor(tier)) },
            question: { type: 'string' },
            options: { type: 'array', items: { type: 'string' } },
          },
          required: ['section', 'question', 'options'],
        },
      },
      covered: { type: 'array', items: { type: 'string', enum: Object.keys(sectionsFor(tier)) } },
    },
    required: ['questions', 'covered'],
  };
}

// Keep the first questions, drop unknown sections, give each one an id.
export function cleanQuestions(list, tier) {
  const sections = sectionsFor(tier);
  const { max, maxOptions } = TIERS[tier];
  return list
    .filter((q) => q.section in sections)
    .slice(0, max)
    .map((q, i) => ({ id: `q${i + 1}`, section: q.section, question: q.question, options: q.options.slice(0, maxOptions) }));
}

export default async function handler(req, res) {
  const problem = checkRequest(req);
  if (problem) return res.status(problem.status).json({ error: problem.error });

  const tier = req.body.tier === 'pro' ? 'pro' : 'standard';
  const { model, rules, maxTokens } = TIERS[tier];
  const effort = tier === 'pro' ? PRO_EFFORT : undefined;
  const timeoutMs = tier === 'pro' ? PRO_QUESTIONS_TIMEOUT_MS : undefined;
  const system = [readText('prompts', rules), notesBlock(), sectionsText(tier)].join('\n\n');

  const start = Date.now();
  try {
    const { data } = await xai.chat({ model, system, user: userMessage(req.body.prompt), schema: schemaFor(tier), maxTokens, effort, timeoutMs });
    const sections = sectionsFor(tier);
    const covered = [...new Set(data.covered || [])].filter((id) => id in sections);
    return res.status(200).json({ questions: cleanQuestions(data.questions, tier), covered, ms: Date.now() - start });
  } catch (err) {
    if (err.name === 'TimeoutError') return res.status(504).json({ error: 'Grok took too long to write the questions. Try again.' });
    return res.status(502).json({ error: 'Grok did not answer. Try again.' });
  }
}
