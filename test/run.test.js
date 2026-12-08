import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeReq, fakeRes } from './helpers.js';
import { xai } from '../lib/xai.js';
import handler from '../api/run.js';
import { MAIN_MODEL } from '../lib/config.js';

let seen = null;
xai.text = async (args) => { seen = args; return { text: 'An output.', tokens: 321 }; };

test('no passcode gives 401 and does not call xAI', async () => {
  seen = null;
  const res = fakeRes();
  await handler(fakeReq({ prompt: 'hi' }, null), res);
  assert.equal(res.statusCode, 401);
  assert.equal(seen, null);
});

test('a good request returns output, ms and tokens', async () => {
  const res = fakeRes();
  await handler(fakeReq({ prompt: 'Write a haiku.' }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.output, 'An output.');
  assert.equal(typeof res.body.ms, 'number');
  assert.equal(res.body.tokens, 321);
  assert.equal(seen.model, MAIN_MODEL);
  assert.equal(seen.maxTokens, 2000);
  assert.equal(seen.system, undefined);
});

test('the same length check as the other functions', async () => {
  const res = fakeRes();
  await handler(fakeReq({ prompt: 'a'.repeat(20001) }), res);
  assert.equal(res.statusCode, 400);
});
