import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fakeReq, fakeRes } from './helpers.js';
import { xai } from '../lib/xai.js';
import questions from '../api/questions.js';
import rewrite from '../api/rewrite.js';
import { FAST_MODEL, MAIN_MODEL } from '../lib/config.js';
import { sectionsFor } from '../lib/sections.js';
import { sectionCounts, tierResults } from '../src/js/stats.js';

test('Rage Prompt questions: up to 6, up to 5 options, main model, rage rules, Pro time limit', async () => {
  let seen;
  const list = Array.from({ length: 8 }, (_, i) => ({ section: 'goal', question: 'Q' + i + '?', options: ['a', 'b', 'c', 'd', 'e', 'f'] }));
  xai.chat = async (args) => { seen = args; return { data: { questions: list }, tokens: 100 }; };
  const res = fakeRes();
  await questions(fakeReq({ prompt: 'make a ping pong game', tier: 'rage' }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.questions.length, 6);
  assert.equal(res.body.questions[0].options.length, 5);
  assert.equal(seen.model, MAIN_MODEL);
  assert.ok(seen.system.includes('# Rage Prompt questions'));
  assert.equal(seen.timeoutMs, 120000);
});

test('Rage Prompt can use the Pro sections, Standard still cannot', async () => {
  assert.ok('rules' in sectionsFor('rage'));
  assert.ok(!('rules' in sectionsFor('standard')));
  xai.chat = async () => ({ data: { questions: [{ section: 'checks', question: 'Q?', options: [] }] }, tokens: 1 });
  const res = fakeRes();
  await questions(fakeReq({ prompt: 'x', tier: 'rage' }), res);
  assert.equal(res.body.questions.length, 1);
});

test('Standard and Pro questions are unchanged by Rage Prompt', async () => {
  let seen;
  xai.chat = async (args) => { seen = args; return { data: { questions: [] }, tokens: 1 }; };
  await questions(fakeReq({ prompt: 'x', tier: 'standard' }), fakeRes());
  assert.equal(seen.model, FAST_MODEL);
  assert.ok(seen.system.includes('# Standard questions'));
  assert.equal(seen.timeoutMs, undefined);
  await questions(fakeReq({ prompt: 'x', tier: 'pro' }), fakeRes());
  assert.equal(seen.model, MAIN_MODEL);
  assert.ok(seen.system.includes('# Pro questions'));
  assert.ok(!seen.system.includes('Rage'));
});

test('an unknown tier still falls back to Standard', async () => {
  let seen;
  xai.chat = async (args) => { seen = args; return { data: { questions: [] }, tokens: 1 }; };
  await questions(fakeReq({ prompt: 'x', tier: 'basic' }), fakeRes());
  assert.ok(seen.system.includes('# Standard questions'));
});

test('Rage Prompt rewrite: main model, rage rules, returns open, invented, tokens', async () => {
  let seen;
  xai.chat = async (args) => {
    seen = args;
    return { data: { prompt: 'PING PONG\nKEYWORDS BY AREA\nGame feel: hit stop, screen shake, coyote time\n1. Hold 120 fps.', added: [{ section: 'checks', note: 'Added proof.' }], open: ['No reference for the visual style.'] }, tokens: 9000 };
  };
  const res = fakeRes();
  const answers = [{ section: 'goal', question: 'Which style?', answer: 'Arcade', decide: false }];
  await rewrite(fakeReq({ prompt: 'make a ping pong game', tier: 'rage', answers }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(seen.model, MAIN_MODEL);
  assert.ok(seen.system.includes('# Rage Prompt write'));
  assert.ok(!seen.system.includes('<example>'));
  assert.ok(seen.user.includes('Arcade'));
  assert.equal(seen.timeoutMs, 120000);
  assert.deepEqual(res.body.invented, ['120']); // numbers check still runs
  assert.deepEqual(res.body.open, ['No reference for the visual style.']);
  assert.equal(res.body.tokens, 9000);
  assert.equal(res.body.model, MAIN_MODEL);
});

test('Rage Prompt rewrite strips leaked notes', async () => {
  const { notesText } = await import('../lib/prompt-files.js');
  const line = notesText().split('\n').find((l) => l.trim().length > 30).trim();
  xai.chat = async () => ({ data: { prompt: 'SPEC\n1. Do it.\n' + line, added: [], open: [] }, tokens: 1 });
  const res = fakeRes();
  await rewrite(fakeReq({ prompt: 'make a game', tier: 'rage', answers: [] }), res);
  assert.equal(res.statusCode, 200);
  assert.ok(!res.body.prompt.includes(line));
});

test('slow Rage Prompt calls give 504, like Pro', async () => {
  xai.chat = async () => { throw Object.assign(new Error('timeout'), { name: 'TimeoutError' }); };
  const res1 = fakeRes();
  await questions(fakeReq({ prompt: 'x', tier: 'rage' }), res1);
  assert.equal(res1.statusCode, 504);
  const res2 = fakeRes();
  await rewrite(fakeReq({ prompt: 'x', tier: 'rage', answers: [] }), res2);
  assert.equal(res2.statusCode, 504);
});

test('stats count Rage Prompt runs and tests', () => {
  const records = [{ tier: 'rage', covered: ['goal'], test: 'won' }, { tier: 'standard', covered: [], test: 'lost' }, { tier: 'rage', covered: ['goal'], test: 'same' }];
  const goal = sectionCounts(records, ['goal'])[0];
  assert.equal(goal.last, 2);
  assert.equal(goal.lastOf, 3);
  assert.deepEqual(tierResults(records).rage, { won: 1, lost: 0, same: 1 });
  assert.deepEqual(tierResults(records).standard, { won: 0, lost: 1, same: 0 });
});
