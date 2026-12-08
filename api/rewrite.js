import { xai } from '../lib/xai.js';
import { FAST_MODEL, MAX_PROMPT } from '../lib/config.js';
import { readText } from '../lib/files.js';

const schema = {
  type: 'object',
  properties: { prompt: { type: 'string' } },
  required: ['prompt'],
};

export default async function handler(req, res) {
  if (req.method !== 'POST') return res.status(405).json({ error: 'Use POST.' });

  const passcode = req.headers['x-passcode'];
  if (!passcode || passcode !== process.env.SITE_PASSCODE) {
    return res.status(401).json({ error: 'Wrong passcode.' });
  }

  const prompt = req.body?.prompt;
  if (typeof prompt !== 'string' || prompt.trim() === '') {
    return res.status(400).json({ error: 'The prompt is empty.' });
  }
  if (prompt.length > MAX_PROMPT) {
    return res.status(400).json({ error: 'The prompt is longer than 20,000 characters.' });
  }

  const system = readText('prompts', 'basic.md') + '\n\n' + readText('prompts', 'notes.md');
  const user = `<prompt>\n${prompt}\n</prompt>`;

  const start = Date.now();
  try {
    const { data } = await xai.chat({ model: FAST_MODEL, system, user, schema, maxTokens: 8000 });
    return res.status(200).json({ prompt: data.prompt, model: FAST_MODEL, ms: Date.now() - start });
  } catch {
    // no retry, and never log the prompt or the key
    return res.status(502).json({ error: 'Grok did not answer. Try again.' });
  }
}
