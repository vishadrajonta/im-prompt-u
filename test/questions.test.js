import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeReq, fakeRes } from './helpers.js';
import { xai } from '../lib/xai.js';
import handler from '../api/questions.js';

const q = (section, n) => ({ section, question: `Question ${n}?`, options: ['Yes', 'No'] });
const fakeReturns = (questions) => { xai.chat = async () => ({ data: { questions }, tokens: 10 }); };

test('5 questions from the model give 3', async () => {
  fakeReturns([1, 2, 3, 4, 5].map((n) => q('goal', n)));
  const res = fakeRes();
  await handler(fakeReq({ prompt: 'write a cover letter', tier: 'standard' }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.questions.length, 3);
  assert.deepEqual(Object.keys(res.body.questions[0]).sort(), ['id', 'options', 'question', 'section']);
  assert.equal(typeof res.body.ms, 'number');
});

test('a question with an unknown section is dropped', async () => {
  fakeReturns([q('goal', 1), q('mood', 2), q('format', 3)]);
  const res = fakeRes();
  await handler(fakeReq({ prompt: 'write a cover letter', tier: 'standard' }), res);
  assert.deepEqual(res.body.questions.map((x) => x.section), ['goal', 'format']);
});

test('0 questions give an empty list', async () => {
  fakeReturns([]);
  const res = fakeRes();
  await handler(fakeReq({ prompt: 'Summarize this', tier: 'standard' }), res);
  assert.deepEqual(res.body.questions, []);
});

test('the same passcode and length checks as P1', async () => {
  const res1 = fakeRes();
  await handler(fakeReq({ prompt: 'hi', tier: 'standard' }, null), res1);
  assert.equal(res1.statusCode, 401);
  const res2 = fakeRes();
  await handler(fakeReq({ prompt: 'a'.repeat(20001), tier: 'standard' }), res2);
  assert.equal(res2.statusCode, 400);
});

test('covered lists only known section ids', async () => {
  xai.chat = async () => ({ data: { questions: [], covered: ['goal', 'mood', 'format', 'goal'] }, tokens: 1 });
  const res = fakeRes();
  await handler(fakeReq({ prompt: 'x', tier: 'standard' }), res);
  assert.deepEqual(res.body.covered, ['goal', 'format']);
});
