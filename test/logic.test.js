import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldBuildNow, answersToSend } from '../logic.js';

const questions = [
  { id: 'q1', section: 'goal', question: 'Newsroom or tech?', options: ['Newsroom', 'Tech'] },
  { id: 'q2', section: 'format', question: 'How long?', options: ['One page', 'Half a page'] },
  { id: 'q3', section: 'audience', question: 'Who reads it?', options: ['Editor', 'HR'] },
];

test('0 questions go straight to the build', () => {
  assert.equal(shouldBuildNow([]), true);
  assert.equal(shouldBuildNow(questions), false);
});

test('skipped questions are not sent', () => {
  const picks = {
    q1: { choice: 'Newsroom', other: '', skip: false },
    q2: { choice: 'One page', other: '', skip: true },
    q3: { choice: null, other: '', skip: false },
  };
  assert.deepEqual(answersToSend(questions, picks), [
    { section: 'goal', question: 'Newsroom or tech?', answer: 'Newsroom' },
  ]);
});

test('"Other" text is sent instead of a chosen option', () => {
  const picks = { q1: { choice: 'Tech', other: 'A local radio station', skip: false } };
  assert.equal(answersToSend(questions, picks)[0].answer, 'A local radio station');
});
