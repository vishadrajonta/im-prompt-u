// Fail-safe helpers for the Rage Prompt tier only. Standard and Pro do not use this file.
//
// Layer 1: readJson() finds the JSON in a reply even when it is wrapped in markdown
//          fences, has text around it, or was cut off near the end.
// Layer 2: withFallback() tries the main model, then the fast model.
// Layer 3: localQuestions() and localSpec() build a usable answer on the server
//          when both models fail, so the page always gets a 200 response.
import { FAST_MODEL, MAIN_MODEL } from './config.js';
import { xai } from './xai.js';

// Time limits per call. Worst case is both calls timing out:
// questions 100 s + 40 s, spec 150 s + 60 s, both under Vercel's 300 s limit.
export const RAGE_QUESTIONS_MAIN_MS = 100000;
export const RAGE_QUESTIONS_FAST_MS = 40000;
export const RAGE_SPEC_MAIN_MS = 150000;
export const RAGE_SPEC_FAST_MS = 60000;

// ---- Layer 1: lenient JSON reading ----

// Reads one JSON value starting at text[start], even if the end is missing.
// Missing closing brackets are added; a cut-off string is closed.
function readBalanced(text, start) {
  const stack = [];
  let inString = false;
  let escaped = false;
  let out = '';
  for (let i = start; i < text.length; i++) {
    const c = text[i];
    // a raw line break inside a string is not valid JSON; escape it
    if (inString && (c === '\n' || c === '\r' || c === '\t')) { out += c === '\n' ? '\\n' : c === '\r' ? '\\r' : '\\t'; continue; }
    out += c;
    if (inString) {
      if (escaped) escaped = false;
      else if (c === '\\') escaped = true;
      else if (c === '"') inString = false;
      continue;
    }
    if (c === '"') inString = true;
    else if (c === '{' || c === '[') stack.push(c);
    else if (c === '}' || c === ']') {
      stack.pop();
      if (stack.length === 0) return out;
    }
  }
  // cut off: close what is open
  let part = out;
  if (inString) part += '"';
  part = part.replace(/,\s*$/, '').replace(/:\s*$/, ': null');
  while (stack.length) part += stack.pop() === '{' ? '}' : ']';
  return part;
}

// Returns the parsed object, or null when nothing usable is found.
export function readJson(text) {
  if (typeof text !== 'string') return null;
  const cleaned = text.replace(/\`\`\`(?:json)?/gi, '').trim();
  try {
    const whole = JSON.parse(cleaned);
    if (whole && typeof whole === 'object') return whole;
  } catch { /* look for JSON inside the text */ }
  // objects first, so an array inside a broken object is not mistaken for the whole reply
  const starts = [];
  for (let i = 0; i < cleaned.length; i++) if (cleaned[i] === '{' || cleaned[i] === '[') starts.push(i);
  starts.sort((a, b) => (cleaned[a] === '{') === (cleaned[b] === '{') ? a - b : cleaned[a] === '{' ? -1 : 1);
  for (const i of starts) {
    try {
      const value = JSON.parse(readBalanced(cleaned, i));
      if (value && typeof value === 'object') return value;
    } catch { /* try the next bracket */ }
  }
  return null;
}

// ---- Layer 2: main model, then fast model ----

// call(model, timeoutMs) must return a usable result or throw.
// Returns { result, model }, or { result: null } when both models failed.
export async function withFallback(call, mainMs, fastMs) {
  for (const [model, timeoutMs] of [[MAIN_MODEL, mainMs], [FAST_MODEL, fastMs]]) {
    try {
      const result = await call(model, timeoutMs);
      if (result) return { result, model };
    } catch { /* try the next model; never log the prompt or the key */ }
  }
  return { result: null, model: null };
}

// ---- Layer 3: local fallbacks ----

// Five general interview questions, used when both models fail.
// The options are tap-able starting points; the user can always type their own answer.
export function localQuestions() {
  return [
    { id: 'q1', section: 'goal', question: 'What should the finished result do or achieve?', options: ['Build something that works', 'Create something to show or publish', 'Explain or summarise something', 'Plan or organise something'] },
    { id: 'q2', section: 'example', question: 'Is there a reference, example or style it should be like?', options: ['Keep it simple and minimal', 'Make it polished and detailed', 'Make it bold and striking', 'No reference, you choose'] },
    { id: 'q3', section: 'checks', question: 'What feel or quality bar should the result meet?', options: ['Good enough to try out', 'Clean and professional', 'As good as a strong example in this field'] },
    { id: 'q4', section: 'limits', question: 'What must not change, or is out of scope?', options: ['Keep what I already described', 'Do not add extra features', 'Keep it short', 'Nothing is fixed'] },
    { id: 'q5', section: 'checks', question: 'How will you tell that the result is good?', options: ['It runs or displays without errors', 'It matches my description', 'It matches my reference'] },
  ];
}

const text = (value) => (typeof value === 'string' ? value.trim() : '');

// Answers grouped by what they are about.
function answerLines(answers, sections) {
  return (Array.isArray(answers) ? answers : [])
    .filter((a) => a && sections.includes(a.section))
    .map((a) => (a.decide ? '- Decide this and report the choice: ' + text(a.question) : '- ' + text(a.question) + ' ' + text(a.answer)).trim())
    .filter((line) => line !== '-' && line !== '');
}

// A structured Rage Prompt spec built from the prompt and the answers alone.
export function localSpec(prompt, answers) {
  const list = Array.isArray(answers) ? answers : [];
  const used = ['goal', 'audience', 'context', 'example', 'limits', 'checks'];
  const other = list.filter((a) => a && !used.includes(a.section));
  const lines = (sections) => answerLines(list, sections);

  const requirements = [
    '1. Do what the goal above describes. Keep every detail the user gave, word for word where it matters.',
    ...other.map((a, i) => (i + 2) + '. ' + (a.decide ? 'Decide this and report the choice: ' + text(a.question) : text(a.question) + ' ' + text(a.answer)).trim()),
    (other.length + 2) + '. Work through the task in clear steps, and check each step before moving on.',
    (other.length + 3) + '. Do not add features, facts or details the user did not ask for.',
  ];

  const open = [
    'The AI models did not answer, so this spec was built on the site from your prompt and answers.',
    'References and style were not expanded. Add examples if you have them.',
    'The keyword list is general. Add terms from your own field for more control.',
  ];

  const section = (title, body) => title + '\n' + (body.length ? body.join('\n') : '');
  const goal = ['Your request:', text(prompt), ...lines(['goal', 'audience', 'context'])];
  const refs = lines(['example']);
  const limits = lines(['limits']);
  const checks = lines(['checks']);

  const parts = [
    'RAGE PROMPT SPEC',
    section('GOAL', goal),
    section('REFERENCES', refs.length ? refs : ['No reference was given. Choose a fitting style and say what you chose.']),
    section('KEYWORDS BY AREA', [
      'Structure: clear sections, one idea per part, logical order',
      'Clarity: plain words, specific terms, concrete details',
      'Quality: consistency, completeness, polish, edge cases',
      'Use the terms that fit this task, and name the techniques you use.',
    ]),
    section('REQUIREMENTS', requirements),
    section('FEEL AND QUALITY BAR', ['The result should feel finished, consistent and carefully made.', 'Match the quality of a strong example in this field.']),
    section('LIMITS', [...limits, 'Do not invent numbers, names, files, brands or facts. Describe missing details in words.']),
    section('CHECKS (SHOW PROOF)', [...checks, 'Show the finished result, and say how you checked it against this spec.']),
    section('REPORT', ['List what you made, any choices you made, and anything you could not do.']),
    section('ASSUMPTIONS', open),
  ];
  return { prompt: parts.join('\n\n'), open };
}
