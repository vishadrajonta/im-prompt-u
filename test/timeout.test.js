import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeReq, fakeRes } from './helpers.js';
import { xai } from '../lib/xai.js';
import questions from '../api/questions.js';
import rewrite from '../api/rewrite.js';

// fake slow xai: gives up like the real one does when its timeout runs out
const slow = async () => { throw Object.assign(new Error('timeout'), { name: 'TimeoutError' }); };

test('slow Pro questions give 504 with a friendly message', async () => {
  let seen;
  xai.chat = (args) => { seen = args; return slow(args); };
  const res = fakeRes();
  await questions(fakeReq({ prompt: 'make my mac note app save more reliably', tier: 'pro' }), res);
  assert.equal(res.statusCode, 504);
  assert.match(res.body.error, /took too long/);
  assert.equal(seen.timeoutMs, 25000);
  assert.equal(seen.effort, 'low');
});

test('slow Pro spec gives 504 with a friendly message', async () => {
  let seen;
  xai.chat = (args) => { seen = args; return slow(args); };
  const res = fakeRes();
  await rewrite(fakeReq({ prompt: 'make my mac note app save more reliably', tier: 'pro', answers: [] }), res);
  assert.equal(res.statusCode, 504);
  assert.match(res.body.error, /took too long/);
  assert.equal(seen.timeoutMs, 35000);
  assert.equal(seen.effort, 'low');
});

test('Standard questions keep the default effort and no timeout', async () => {
  let seen;
  xai.chat = async (args) => { seen = args; return { data: { questions: [], covered: [] }, tokens: 1 }; };
  await questions(fakeReq({ prompt: 'x', tier: 'standard' }), fakeRes());
  assert.equal(seen.effort, undefined);
  assert.equal(seen.timeoutMs, undefined);
});
