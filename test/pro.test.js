import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeReq, fakeRes } from './helpers.js';
import { xai } from '../lib/xai.js';
import questions from '../api/questions.js';
import rewrite from '../api/rewrite.js';
import { MAIN_MODEL } from '../lib/config.js';

test('Pro questions: up to 10, Pro sections allowed, options can be empty, main model', async () => {
  let model;
  const list = Array.from({ length: 12 }, (_, i) => ({ section: i % 2 ? 'rules' : 'errors', question: `Q${i}?`, options: [] }));
  xai.chat = async (args) => { model = args.model; return { data: { questions: list }, tokens: 100 }; };
  const res = fakeRes();
  await questions(fakeReq({ prompt: 'make my mac note app save more reliably', tier: 'pro' }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.questions.length, 10);
  assert.deepEqual(res.body.questions[0].options, []);
  assert.equal(model, MAIN_MODEL);
});

test('Standard questions still drop Pro-only sections', async () => {
  xai.chat = async () => ({ data: { questions: [{ section: 'rules', question: 'Q?', options: ['a', 'b'] }] }, tokens: 1 });
  const res = fakeRes();
  await questions(fakeReq({ prompt: 'x', tier: 'standard' }), res);
  assert.deepEqual(res.body.questions, []);
});

test('Pro rewrite returns prompt, added, open, model, ms and tokens', async () => {
  let seen;
  xai.chat = async (args) => {
    seen = args;
    return { data: { prompt: 'SAVE RULES\n1. Save 1 second after the last change.\n2. Retry after 30 seconds.', added: [{ section: 'requirements', note: 'Added the save delay.' }], open: ['No way to check the result.'] }, tokens: 6120 };
  };
  const res = fakeRes();
  const answers = [{ section: 'requirements', question: 'Delay?', answer: '1 second after the last change', decide: false }];
  await rewrite(fakeReq({ prompt: 'make my mac note app save more reliably', tier: 'pro', answers }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.invented, undefined); // no numbers check any more
  assert.deepEqual(res.body.open, ['No way to check the result.']);
  assert.equal(res.body.tokens, 6120);
  assert.equal(res.body.model, MAIN_MODEL);
  assert.equal(typeof res.body.ms, 'number');
  assert.ok(seen.system.includes('<example>') && seen.system.includes('style only'));
});
