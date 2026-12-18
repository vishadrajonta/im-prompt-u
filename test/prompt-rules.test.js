import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeReq, fakeRes } from './helpers.js';
import { xai } from '../lib/xai.js';
import rewrite from '../api/rewrite.js';

// The numbers check was removed. Instead, every write prompt must tell Grok
// not to add raw or made-up numbers, and (Pro, Rage Prompt) to list gaps as assumptions.
const NO_NUMBERS = /Do not put raw numeric values or made-up numbers/;
const USER_GAVE = /unless the user gave that number in the prompt or the answers/;

async function systemFor(tier) {
  let seen;
  xai.chat = async (args) => { seen = args; return { data: { prompt: 'x', added: [], open: [] }, tokens: 1 }; };
  const res = fakeRes();
  await rewrite(fakeReq({ prompt: 'make a thing', tier, answers: [] }), res);
  assert.equal(res.statusCode, 200);
  return seen.system;
}

test('Standard rewrite prompt forbids raw or made-up numbers', async () => {
  const system = await systemFor('standard');
  assert.match(system, NO_NUMBERS);
  assert.match(system, USER_GAVE);
});

test('Pro write prompt forbids raw or made-up numbers and lists gaps as assumptions', async () => {
  const system = await systemFor('pro');
  assert.match(system, NO_NUMBERS);
  assert.match(system, USER_GAVE);
  assert.match(system, /open gap as an assumption in "open"/);
});

test('Rage Prompt write prompt forbids raw or made-up numbers and lists gaps as assumptions', async () => {
  const system = await systemFor('rage');
  assert.match(system, NO_NUMBERS);
  assert.match(system, USER_GAVE);
  assert.match(system, /ASSUMPTIONS section and in "open"/);
});
