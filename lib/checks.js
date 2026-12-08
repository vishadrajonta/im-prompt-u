import { MAX_PROMPT } from './config.js';

// Checks shared by every function. Returns null when the request is fine,
// or { status, error } when it is not.
export function checkRequest(req) {
  if (req.method !== 'POST') return { status: 405, error: 'Use POST.' };

  const passcode = req.headers['x-passcode'];
  if (!passcode || passcode !== process.env.SITE_PASSCODE) {
    return { status: 401, error: 'Wrong passcode.' };
  }

  const prompt = req.body?.prompt;
  if (typeof prompt !== 'string' || prompt.trim() === '') {
    return { status: 400, error: 'The prompt is empty.' };
  }
  if (prompt.length > MAX_PROMPT) {
    return { status: 400, error: 'The prompt is longer than 20,000 characters.' };
  }
  return null;
}

// Puts the prompt (and the answers, if any) in tags for the user message.
export function userMessage(prompt, answers) {
  let text = `<prompt>\n${prompt}\n</prompt>`;
  if (answers) text += `\n\n<answers>\n${JSON.stringify(answers, null, 2)}\n</answers>`;
  return text;
}
