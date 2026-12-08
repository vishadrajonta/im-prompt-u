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
  await handler(fakeReq({ prompt: 'hi', tier: 'basic' }, null), res);
  assert.equal(res.statusCode, 401);
  assert.equal(calls, 0);
});

test('an empty prompt gives 400', async () => {
  const res = fakeRes();
  await handler(fakeReq({ prompt: '   ', tier: 'basic' }), res);
  assert.equal(res.statusCode, 400);
});

test('a 20,001-character prompt gives 400', async () => {
  const res = fakeRes();
  await handler(fakeReq({ prompt: 'a'.repeat(20001), tier: 'basic' }), res);
  assert.equal(res.statusCode, 400);
});

test('a good request returns prompt, model and ms', async () => {
  const res = fakeRes();
  await handler(fakeReq({ prompt: 'write a leter', tier: 'basic' }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.prompt, 'Better prompt.');
  assert.equal(typeof res.body.model, 'string');
  assert.equal(typeof res.body.ms, 'number');
});

test('an xAI failure gives 502', async () => {
  const saved = xai.chat;
  xai.chat = async () => { throw new Error('down'); };
  const res = fakeRes();
  await handler(fakeReq({ prompt: 'hello', tier: 'basic' }), res);
  xai.chat = saved;
  assert.equal(res.statusCode, 502);
});
