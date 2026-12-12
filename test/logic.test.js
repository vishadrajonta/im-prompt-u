import { test } from 'node:test';
import assert from 'node:assert/strict';
import { shouldBuildNow, answersToSend } from '../src/js/logic.js';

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

import { proAnswersToSend, groupBySection } from '../src/js/logic.js';

test('"Let the model decide" sends decide: true and no answer text', () => {
  const qs = [
    { id: 'q1', section: 'requirements', question: 'How long after the last change should it save?', options: [] },
    { id: 'q2', section: 'errors', question: 'What if a save fails?', options: [] },
    { id: 'q3', section: 'checks', question: 'Which tests?', options: [] },
  ];
  const picks = {
    q1: { text: '1 second after the last change', choice: null, skip: false, decide: false },
    q2: { text: 'typed then changed my mind', choice: null, skip: false, decide: true },
    q3: { text: '', choice: null, skip: true, decide: false },
  };
  assert.deepEqual(proAnswersToSend(qs, picks), [
    { section: 'requirements', question: 'How long after the last change should it save?', answer: '1 second after the last change', decide: false },
    { section: 'errors', question: 'What if a save fails?', answer: '', decide: true },
  ]);
});

test('Pro questions are grouped by section', () => {
  const qs = [{ id: 'q1', section: 'goal' }, { id: 'q2', section: 'rules' }, { id: 'q3', section: 'goal' }];
  const groups = groupBySection(qs);
  assert.deepEqual([...groups.keys()], ['goal', 'rules']);
  assert.equal(groups.get('goal').length, 2);
});
