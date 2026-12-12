import { test } from 'node:test';
import assert from 'node:assert/strict';
import { diffWords } from '../src/js/diff.js';

const marks = (parts) => parts.filter((p) => p.type !== 'same');
const rebuild = (parts, skip) => parts.filter((p) => p.type !== skip).map((p) => p.text).join('');

test('no change gives no marks', () => {
  assert.equal(marks(diffWords('write a cover letter', 'write a cover letter')).length, 0);
});

test('one added word', () => {
  const m = marks(diffWords('write a letter', 'write a cover letter'));
  assert.deepEqual(m.map((p) => [p.type, p.text.trim()]).filter((x) => x[1]), [['add', 'cover']]);
});

test('one removed word', () => {
  const m = marks(diffWords('write a cover letter', 'write a letter'));
  assert.deepEqual(m.map((p) => [p.type, p.text.trim()]).filter((x) => x[1]), [['del', 'cover']]);
});

test('a moved sentence is marked as removed and added', () => {
  const before = 'Be brief. Write a cover letter.';
  const after = 'Write a cover letter. Be brief.';
  const parts = diffWords(before, after);
  assert.ok(parts.some((p) => p.type === 'add' && p.text.includes('Be brief.')) ||
            parts.some((p) => p.type === 'del' && p.text.includes('Write')));
  assert.equal(rebuild(parts, 'del'), after);
  assert.equal(rebuild(parts, 'add'), before);
});
