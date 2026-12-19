import { xai } from '../lib/xai.js';
import { FAST_MODEL, MAIN_MODEL, PRO_QUESTIONS_TIMEOUT_MS } from '../lib/config.js';
import { readText } from '../lib/files.js';
import { checkRequest, userMessage } from '../lib/checks.js';
import { notesBlock } from '../lib/prompt-files.js';
import { sectionsFor, sectionsText } from '../lib/sections.js';
import { readJson, withFallback, localQuestions, RAGE_QUESTIONS_MAIN_MS, RAGE_QUESTIONS_FAST_MS } from '../lib/rage-safe.js';

// Standard: few, quick questions. Pro: a full interview with the main model.
// Rage Prompt: a shorter interview about domain, references, feel and limits.
const TIERS = {
  standard: { model: FAST_MODEL, rules: 'standard-questions.md', max: 3, maxOptions: 4, maxTokens: 2000 },
  pro: { model: MAIN_MODEL, rules: 'pro-questions.md', max: 10, maxOptions: 5, maxTokens: 16000 },
  rage: { model: MAIN_MODEL, rules: 'rage-questions.md', max: 6, maxOptions: 5, maxTokens: 16000 },
};

// The JSON shape Grok must return: questions tagged with a section id of this tier,
// plus the section ids the prompt already covers.
function schemaFor(tier) {
  return {
    type: 'object',
    properties: {
      questions: {
        type: 'array',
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

  // tier switch: the page sends standard, pro or rage; anything else becomes Standard
  const tier = req.body.tier in TIERS ? req.body.tier : 'standard';
  const { model, rules, maxTokens } = TIERS[tier];
  // Pro and Rage Prompt use the slower main model, so they get the 2-minute limit
  const timeoutMs = tier === 'standard' ? undefined : PRO_QUESTIONS_TIMEOUT_MS;
  // system message: the tier's question rules, the prompting notes, then the section ids
  const system = [readText('prompts', rules), notesBlock(), sectionsText(tier)].join('\n\n');

  const start = Date.now();

  // Rage Prompt: main model, then fast model, then local questions. Always 200 after the checks above.
  if (tier === 'rage') {
    const sections = sectionsFor('rage');
    let outcome;
    try {
      outcome = await withFallback(async (m, ms) => {
      const reply = await xai.chat({ model: m, system, user: userMessage(req.body.prompt), schema: schemaFor('rage'), maxTokens, timeoutMs: ms, lenient: true });
      const data = reply.data && typeof reply.data === 'object' ? reply.data : readJson(reply.text);
      const list = Array.isArray(data) ? data : data?.questions;
      if (!Array.isArray(list)) return null;
      // keep only well-formed questions, and fill in missing fields
      const questions = list
        .filter((q) => q && typeof q.question === 'string' && q.question.trim())
        .map((q) => ({ section: q.section in sections ? q.section : 'goal', question: q.question, options: Array.isArray(q.options) ? q.options.filter((o) => typeof o === 'string') : [] }));
      if (questions.length === 0) return null;
      const covered = [...new Set(Array.isArray(data?.covered) ? data.covered : [])].filter((id) => id in sections);
      return { questions: cleanQuestions(questions, 'rage'), covered };
      }, RAGE_QUESTIONS_MAIN_MS, RAGE_QUESTIONS_FAST_MS);
    } catch { outcome = { result: null }; }
    if (outcome.result) return res.status(200).json({ ...outcome.result, model: outcome.model, ms: Date.now() - start });
    let fallbackQuestions;
    try { fallbackQuestions = localQuestions(); } catch { fallbackQuestions = []; }
    return res.status(200).json({ questions: fallbackQuestions, covered: [], fallback: 'local', ms: Date.now() - start });
  }

  try {
    const { data } = await xai.chat({ model, system, user: userMessage(req.body.prompt), schema: schemaFor(tier), maxTokens, timeoutMs });
    const sections = sectionsFor(tier);
    const covered = [...new Set(data.covered || [])].filter((id) => id in sections);
    return res.status(200).json({ questions: cleanQuestions(data.questions, tier), covered, ms: Date.now() - start });
  } catch (err) {
    if (err.name === 'TimeoutError') return res.status(504).json({ error: 'Grok took too long to write the questions. Try again.' });
    return res.status(502).json({ error: 'Grok did not answer. Try again.' });
  }
}
