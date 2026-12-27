import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSideBySideDiff } from './codeDiff';

test('computeSideBySideDiff detects modified and added lines accurately', () => {
  const original = [
    'def calculate_average(scores):',
    '    total = sum(scores)',
    '    return total / len(scores)',
  ].join('\n');

  const fixed = [
    'def calculate_average(scores):',
    '    if not scores:',
    '        return 0.0',
    '    total = sum(scores)',
    '    return total / len(scores)',
  ].join('\n');

  const diff = computeSideBySideDiff(original, fixed);
  assert.equal(diff.addedCount, 2);
  assert.equal(diff.removedCount, 0);
  assert.deepEqual(diff.modifiedLineNumbers, [2, 3]);
  assert.equal(diff.rows.length, 5);
  assert.equal(diff.rows[0].type, 'unchanged');
  assert.equal(diff.rows[1].type, 'added');
  assert.equal(diff.rows[2].type, 'added');
});

test('computeSideBySideDiff pairs replaced lines as modified', () => {
  const original = 'x = 1\ny = x / 0';
  const fixed = 'x = 1\ny = x / 2';
  const diff = computeSideBySideDiff(original, fixed);
  assert.equal(diff.rows.length, 2);
  assert.equal(diff.rows[1].type, 'modified');
  assert.equal(diff.rows[1].leftText, 'y = x / 0');
  assert.equal(diff.rows[1].rightText, 'y = x / 2');
});
