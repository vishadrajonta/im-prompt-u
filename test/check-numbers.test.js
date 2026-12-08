import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkNumbers } from '../lib/check-numbers.js';

test('a number from the answers is not listed', () => {
  const spec = 'SAVE RULES\n1. Save 1 second after the last change.\n2. Save at least every 5 seconds.';
  assert.deepEqual(checkNumbers(spec, ['make my app save', '1 second after the last change', 'at least every 5 seconds']), []);
});

test('a new number is listed', () => {
  const spec = 'ERRORS\n1. Try again after 30 seconds.';
  assert.deepEqual(checkNumbers(spec, ['make my app save']), ['30']);
});

test('a list number at the start of a line is not listed', () => {
  const spec = 'RULES\n7. Read all of this task.\n  12) Stop and tell me.';
  assert.deepEqual(checkNumbers(spec, ['do the task']), []);
});
