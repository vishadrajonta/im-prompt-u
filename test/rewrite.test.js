import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeReq, fakeRes } from './helpers.js';
import { xai } from '../lib/xai.js';
import handler from '../api/rewrite.js';

// fake lib/xai.js: never calls the network
let calls = 0;
xai.chat = async () => { calls++; return { data: { prompt: 'Better prompt.' }, tokens: 42 }; };

test('no passcode gives 401 and does not call xAI', async () => {
  calls = 0;
  const res = fakeRes();
  await handler(fakeReq({ prompt: 'hi', tier: 'standard' }, null), res);
  assert.equal(res.statusCode, 401);
  assert.equal(calls, 0);
});

test('an empty prompt gives 400', async () => {
  const res = fakeRes();
  await handler(fakeReq({ prompt: '   ', tier: 'standard' }), res);
  assert.equal(res.statusCode, 400);
});

test('a 20,001-character prompt gives 400', async () => {
  const res = fakeRes();
  await handler(fakeReq({ prompt: 'a'.repeat(20001), tier: 'standard' }), res);
  assert.equal(res.statusCode, 400);
});

test('a good request returns prompt, model and ms', async () => {
  const res = fakeRes();
  await handler(fakeReq({ prompt: 'write a leter', tier: 'standard' }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.prompt, 'Better prompt.');
  assert.equal(typeof res.body.model, 'string');
  assert.equal(typeof res.body.ms, 'number');
});

test('an xAI failure gives 502', async () => {
  const saved = xai.chat;
  xai.chat = async () => { throw new Error('down'); };
  const res = fakeRes();
  await handler(fakeReq({ prompt: 'hello', tier: 'standard' }), res);
  xai.chat = saved;
  assert.equal(res.statusCode, 502);
});

test('Standard puts the answers after the prompt and returns added', async () => {
  let seen;
  const saved = xai.chat;
  xai.chat = async (args) => { seen = args; return { data: { prompt: 'Better.', added: [{ section: 'goal', note: 'Added the goal.' }] }, tokens: 5 }; };
  const res = fakeRes();
  const answers = [{ section: 'goal', question: 'Newsroom or tech?', answer: 'Newsroom' }];
  await handler(fakeReq({ prompt: 'write a cover letter', tier: 'standard', answers }), res);
  xai.chat = saved;
  assert.equal(res.statusCode, 200);
  assert.deepEqual(res.body.added, [{ section: 'goal', note: 'Added the goal.' }]);
  assert.ok(seen.user.indexOf('</prompt>') < seen.user.indexOf('<answers>'));
  assert.ok(seen.user.includes('Newsroom'));
});
