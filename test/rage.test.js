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
  assert.equal(seen.timeoutMs, 100000); // Rage Prompt main-model limit for questions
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

test('Rage Prompt rewrite: main model, rage rules, returns open and tokens', async () => {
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
  assert.equal(seen.timeoutMs, 150000); // Rage Prompt main-model limit for the spec
  assert.equal(res.body.invented, undefined); // no numbers check any more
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

const timeout = () => { throw Object.assign(new Error('timeout'), { name: 'TimeoutError' }); };
const GOOD_Q = { questions: [{ section: 'goal', question: 'What is the goal?', options: ['A game'] }], covered: ['goal'] };
const GOOD_SPEC = { prompt: 'PING PONG\nGOAL\nMake a ping pong game.', added: [], open: [] };

test('Rage Prompt: a MAIN_MODEL timeout falls back to FAST_MODEL (questions and rewrite)', async () => {
  const calls = [];
  xai.chat = async (args) => {
    calls.push([args.model, args.timeoutMs]);
    if (args.model === MAIN_MODEL) return timeout();
    return { data: args.schema.properties.questions ? GOOD_Q : GOOD_SPEC, tokens: 7 };
  };
  const res1 = fakeRes();
  await questions(fakeReq({ prompt: 'make a ping pong game', tier: 'rage' }), res1);
  assert.equal(res1.statusCode, 200);
  assert.equal(res1.body.questions.length, 1);
  assert.equal(res1.body.model, FAST_MODEL);
  const res2 = fakeRes();
  await rewrite(fakeReq({ prompt: 'make a ping pong game', tier: 'rage', answers: [] }), res2);
  assert.equal(res2.statusCode, 200);
  assert.equal(res2.body.prompt, GOOD_SPEC.prompt);
  assert.equal(res2.body.model, FAST_MODEL);
  assert.deepEqual(calls.map((c) => c[0]), [MAIN_MODEL, FAST_MODEL, MAIN_MODEL, FAST_MODEL]);
  assert.deepEqual(calls.map((c) => c[1]), [100000, 40000, 150000, 60000]);
});

test('Rage Prompt: a MAIN_MODEL API error falls back to FAST_MODEL', async () => {
  xai.chat = async (args) => {
    if (args.model === MAIN_MODEL) throw new Error('xAI error 429');
    return { data: GOOD_SPEC, tokens: 3 };
  };
  const res = fakeRes();
  await rewrite(fakeReq({ prompt: 'make a game', tier: 'rage', answers: [] }), res);
  assert.equal(res.statusCode, 200);
  assert.equal(res.body.model, FAST_MODEL);
});

test('Rage Prompt: both models failing gives a 200 local fallback (questions and rewrite)', async () => {
  xai.chat = async () => timeout();
  const res1 = fakeRes();
  await questions(fakeReq({ prompt: 'make a ping pong game', tier: 'rage' }), res1);
  assert.equal(res1.statusCode, 200);
  assert.equal(res1.body.fallback, 'local');
  assert.equal(res1.body.questions.length, 5);
  assert.ok(res1.body.questions.every((q) => q.id && q.section && q.question && Array.isArray(q.options)));

  xai.chat = async () => { throw new Error('xAI error 500'); };
  const res2 = fakeRes();
  const answers = [{ section: 'example', question: 'Style?', answer: 'Arcade', decide: false }];
  await rewrite(fakeReq({ prompt: 'make a ping pong game', tier: 'rage', answers }), res2);
  assert.equal(res2.statusCode, 200);
  assert.equal(res2.body.fallback, 'local');
  for (const h of ['GOAL', 'REFERENCES', 'KEYWORDS BY AREA', 'REQUIREMENTS', 'FEEL AND QUALITY BAR', 'LIMITS', 'CHECKS (SHOW PROOF)', 'REPORT', 'ASSUMPTIONS']) {
    assert.ok(res2.body.prompt.includes(h + '\n'), h);
  }
  assert.ok(res2.body.prompt.includes('make a ping pong game'));
  assert.ok(res2.body.prompt.includes('Arcade'));
  assert.ok(Array.isArray(res2.body.open) && res2.body.open.length > 0);
  assert.deepEqual(res2.body.added, []);
  assert.equal(res2.body.tokens, 0);
});

test('Rage Prompt: fenced, cut-off or plain-text replies are recovered', async () => {
  const fence = String.fromCharCode(96).repeat(3);
  xai.chat = async () => ({ data: null, text: 'Sure!\n' + fence + 'json\n' + JSON.stringify(GOOD_Q) + '\n' + fence + '\nDone.', tokens: 5 });
  const res1 = fakeRes();
  await questions(fakeReq({ prompt: 'make a game', tier: 'rage' }), res1);
  assert.equal(res1.statusCode, 200);
  assert.equal(res1.body.questions[0].question, 'What is the goal?');
  assert.equal(res1.body.fallback, undefined);

  // spec JSON cut off near the end
  xai.chat = async () => ({ data: null, text: '{"prompt": "GAME SPEC\\nGOAL\\nMake it.", "added": [], "open": ["No reference', tokens: 5 });
  const res2 = fakeRes();
  await rewrite(fakeReq({ prompt: 'make a game', tier: 'rage', answers: [] }), res2);
  assert.equal(res2.statusCode, 200);
  assert.ok(res2.body.prompt.startsWith('GAME SPEC'));
  assert.ok(Array.isArray(res2.body.open));

  // plain text spec, no JSON at all
  xai.chat = async () => ({ data: null, text: 'PLAIN SPEC\nGOAL\nMake a game.', tokens: 5 });
  const res3 = fakeRes();
  await rewrite(fakeReq({ prompt: 'make a game', tier: 'rage', answers: [] }), res3);
  assert.equal(res3.statusCode, 200);
  assert.equal(res3.body.prompt, 'PLAIN SPEC\nGOAL\nMake a game.');
  assert.deepEqual(res3.body.open, []);
});

test('Rage Prompt: unusable output from both models gives the local fallback', async () => {
  xai.chat = async () => ({ data: null, text: '', tokens: 0 });
  const res1 = fakeRes();
  await questions(fakeReq({ prompt: 'make a game', tier: 'rage' }), res1);
  assert.equal(res1.statusCode, 200);
  assert.equal(res1.body.fallback, 'local');
  const res2 = fakeRes();
  await rewrite(fakeReq({ prompt: 'make a game', tier: 'rage', answers: [] }), res2);
  assert.equal(res2.statusCode, 200);
  assert.equal(res2.body.fallback, 'local');
});

test('Rage Prompt: missing or wrong passcode still gives 401, empty prompt still gives 400', async () => {
  let calls = 0;
  xai.chat = async () => { calls++; return { data: GOOD_Q, tokens: 1 }; };
  for (const passcode of [null, 'wrong-pass']) {
    const a = fakeRes();
    await questions(fakeReq({ prompt: 'x', tier: 'rage' }, passcode), a);
    assert.equal(a.statusCode, 401);
    const b = fakeRes();
    await rewrite(fakeReq({ prompt: 'x', tier: 'rage' }, passcode), b);
    assert.equal(b.statusCode, 401);
  }
  const c = fakeRes();
  await questions(fakeReq({ prompt: '   ', tier: 'rage' }), c);
  assert.equal(c.statusCode, 400);
  const d = fakeRes();
  await rewrite(fakeReq({ prompt: '', tier: 'rage' }), d);
  assert.equal(d.statusCode, 400);
  assert.equal(calls, 0);
});

test('Pro still returns 504 on a timeout (unchanged)', async () => {
  xai.chat = async () => timeout();
  const res = fakeRes();
  await rewrite(fakeReq({ prompt: 'x', tier: 'pro', answers: [] }), res);
  assert.equal(res.statusCode, 504);
});

test('stats count Rage Prompt runs and tests', () => {
  const records = [{ tier: 'rage', covered: ['goal'], test: 'won' }, { tier: 'standard', covered: [], test: 'lost' }, { tier: 'rage', covered: ['goal'], test: 'same' }];
  const goal = sectionCounts(records, ['goal'])[0];
  assert.equal(goal.last, 2);
  assert.equal(goal.lastOf, 3);
  assert.deepEqual(tierResults(records).rage, { won: 1, lost: 0, same: 1 });
  assert.deepEqual(tierResults(records).standard, { won: 0, lost: 1, same: 0 });
});
