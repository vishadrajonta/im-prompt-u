import { test } from 'node:test';
import assert from 'node:assert/strict';
import { improvedIsA, addRecord, sectionCounts, tierResults, testResult, MAX_RECORDS } from '../src/js/stats.js';

test('random order: in 1,000 runs the improved prompt is A 450–550 times', () => {
  let a = 0;
  for (let i = 0; i < 1000; i++) if (improvedIsA()) a++;
  assert.ok(a >= 450 && a <= 550, `A was ${a} times`);
});

test('panel numbers with 25 sample records', () => {
  const records = [];
  // 5 old runs, then 10 runs that cover "goal" 2 times, then 10 runs that cover it 6 times
  for (let i = 0; i < 5; i++) records.push({ tier: 'standard', covered: ['goal', 'audience'] });
  for (let i = 0; i < 10; i++) records.push({ tier: 'standard', covered: i < 2 ? ['goal'] : [] });
  for (let i = 0; i < 10; i++) records.push({ tier: i % 2 ? 'pro' : 'standard', covered: i < 6 ? ['goal', 'format'] : ['audience'] });
  records.splice(3, 0, { tier: 'basic', covered: [], test: 'won' }); // Basic records do not count as runs
  const counts = Object.fromEntries(sectionCounts(records, ['goal', 'audience', 'format']).map((c) => [c.section, c]));
  assert.deepEqual(counts.goal, { section: 'goal', last: 6, lastOf: 10, before: 2, beforeOf: 10 });
  assert.deepEqual(counts.audience, { section: 'audience', last: 4, lastOf: 10, before: 0, beforeOf: 10 });
  assert.equal(counts.format.before, 0);
});

test('tier results count won, lost and same', () => {
  const records = [
    { tier: 'standard', test: 'won' }, { tier: 'standard', test: 'won' }, { tier: 'standard', test: 'lost' },
    { tier: 'standard', test: 'same' }, { tier: 'standard', test: null }, { tier: 'pro', test: 'won' },
  ];
  assert.deepEqual(tierResults(records).standard, { won: 2, lost: 1, same: 1 });
  assert.deepEqual(tierResults(records).pro, { won: 1, lost: 0, same: 0 });
});

test('the 501st record removes the oldest', () => {
  let records = [];
  for (let i = 0; i < MAX_RECORDS; i++) records = addRecord(records, { n: i });
  records = addRecord(records, { n: 500 });
  assert.equal(records.length, 500);
  assert.equal(records[0].n, 1);
  assert.equal(records[499].n, 500);
});

test('the choice becomes won, lost or same for the improved prompt', () => {
  assert.equal(testResult('A', true), 'won');
  assert.equal(testResult('A', false), 'lost');
  assert.equal(testResult('B', false), 'won');
  assert.equal(testResult('same', true), 'same');
});
