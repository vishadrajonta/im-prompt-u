import { xai } from '../lib/xai.js';
import { MAIN_MODEL } from '../lib/config.js';
import { checkRequest } from '../lib/checks.js';

// Side-by-side test: sends one prompt to MAIN_MODEL as the user message, with no system message.
export default async function handler(req, res) {
  const problem = checkRequest(req);
  if (problem) return res.status(problem.status).json({ error: problem.error });

  const start = Date.now();
  try {
    const { text, tokens } = await xai.text({ model: MAIN_MODEL, user: req.body.prompt, maxTokens: 2000 });
    return res.status(200).json({ output: text, ms: Date.now() - start, tokens });
  } catch {
    return res.status(502).json({ error: 'Grok did not answer. Try again.' });
  }
}
