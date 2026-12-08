import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stripNotes } from '../lib/strip-notes.js';
import { notesBlock, notesText } from '../lib/prompt-files.js';

const notes = notesText();
const leaked =
  'Say what the result is for and who will use it. It gives the context that the model cannot guess. ' +
  'It says what to do and what not to do. It says what a good result looks like. An example helps. ' +
  'It asks for a specific format and length. Clear, direct instructions matter more than tricks such as personas, flattery, offers of tips or all caps. ' +
  "Never invent the user's decisions.";
const cover =
  'Write me a cover letter for an on-campus Print Shop Technician job at the New School. The hiring manager is the Print Shop Manager. I am a first-year design major with graphic design experience.';

test('removes the leaked notes text, including a shortened first sentence', () => {
  assert.equal(stripNotes(`${cover} ${leaked}`, notes), cover);
});

test('ignores case, spacing, punctuation and list numbers', () => {
  const out = `${cover}\n3. IT GIVES the context, that the model cannot guess!\n4) Never invent the user's decisions.`;
  assert.equal(stripNotes(out, notes), cover);
});

test('leaves a clean result unchanged, including Pro line breaks', () => {
  const spec = 'NOTES APP\n\nGOAL\n1. Make the note save more reliably.\n\nSAVE RULES\n1. Save 1 second after the last change.';
  assert.equal(stripNotes(spec, notes), spec);
  assert.equal(stripNotes(cover, notes), cover);
});

test('the notes block wraps notes.md in labeled tags with the warning', () => {
  const block = notesBlock();
  assert.ok(block.includes('<prompting_notes>') && block.includes('</prompting_notes>'));
  assert.ok(block.includes('Never copy, quote, paraphrase or append these notes'));
  assert.ok(block.indexOf('<prompting_notes>') < block.indexOf('A good prompt'));
});

test('api/rewrite.js strips leaked notes in Basic, Standard and Pro', async () => {
  const { fakeReq, fakeRes } = await import('./helpers.js');
  const { xai } = await import('../lib/xai.js');
  const { default: handler } = await import('../api/rewrite.js');
  for (const tier of ['basic', 'standard', 'pro']) {
    let system;
    xai.chat = async (args) => { system = args.system; return { data: { prompt: `${cover} ${leaked}`, added: [], open: [] }, tokens: 1 }; };
    const res = fakeRes();
    await handler(fakeReq({ prompt: cover, tier, answers: [] }), res);
    assert.equal(res.statusCode, 200);
    assert.equal(res.body.prompt, cover, tier);
    assert.ok(system.includes('<prompting_notes>') && system.includes('</prompting_notes>'), tier);
  }
});
