import assert from 'node:assert/strict';
import {test} from 'node:test';

import {Check as check} from 'typebox/value';

import {isPlan, lines, parameters, update} from '../../app/lib/plan.ts';

const plan = {steps: ['Read', 'Edit', 'Check'], current: 2};

test('advancing preserves earlier results and replacing steps resets progress', () => {
  const next = update(plan, {current: 3});
  assert.deepEqual(next, {steps: ['Read', 'Edit', 'Check'], current: 3});
  assert.equal(plan.current, 2);
  assert.deepEqual(update(next, {steps: ['Retry']}), {steps: ['Retry'], current: 1});
  assert.deepEqual(next.steps, ['Read', 'Edit', 'Check']);
});

test('finishing keeps the steps in history, cancelling clears them', () => {
  const done = update(plan, {done: true});
  const cancelled = update(plan, {cancel: true});
  assert.deepEqual(done, {steps: plan.steps, current: 4});
  assert.deepEqual(cancelled, {steps: [], current: 1});
  assert.ok(isPlan(done));
  assert.ok(isPlan(cancelled));
  assert.throws(() => update(plan, {current: 4}));
  assert.throws(() => update(cancelled, {done: true}));
});

test('rejects empty or conflicting updates', () => {
  assert.throws(() => update(plan, {}));
  assert.throws(() => update(plan, {steps: []}));
  assert.throws(() => update(plan, {current: 1, done: true}));
  assert.throws(() => update(plan, {cancel: true, steps: ['Retry']}));
  assert.throws(() => update(plan, {cancel: true, current: 1}));
  assert.throws(() => update(plan, {cancel: true, done: true}));
});

test('the tool schema and saved plans enforce the same step limits', () => {
  const longest = 'a'.repeat(200);
  const steps = Array.from({length: 30}, () => longest);
  assert.ok(check(parameters, {steps}));
  assert.ok(isPlan({steps, current: 30}));

  for (const invalid of [[...steps, 'Extra'], [`${longest}a`], [42], ['']]) {
    assert.ok(!check(parameters, {steps: invalid}));
    assert.ok(!isPlan({steps: invalid, current: 1}));
  }

  assert.ok(!check(parameters, {steps: []}));
  assert.ok(!check(parameters, {current: 1, unexpected: true}));
});

test('rejects corrupt positions in saved plans', () => {
  for (const current of [0, -1, 1.5, '2', 5]) {
    assert.ok(!isPlan({...plan, current}));
  }
});

test('strips terminal escapes and control characters from new and restored steps', () => {
  const steps = ['  \u001B[31mRead\u001B[0m\nfile\u202E  '];
  assert.deepEqual(update(plan, {steps}).steps, ['Read file']);
  assert.deepEqual(lines({steps, current: 1}), ['→ 1. Read file']);
  assert.throws(() => update(plan, {steps: [' \u200B\t']}));
});

test('the compact view follows the active step, the full view shows all steps', () => {
  const steps = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  const active = {steps, current: 3};

  assert.deepEqual(lines(active), ['✓ 2. B', '→ 3. C (3/7)', '○ 4. D', '○ 5. E', '○ 6. F']);
  assert.deepEqual(lines({steps, current: 7}), ['✓ 6. F', '→ 7. G']);

  assert.deepEqual(lines(active, true), [
    '✓ 1. A',
    '✓ 2. B',
    '→ 3. C',
    '○ 4. D',
    '○ 5. E',
    '○ 6. F',
    '○ 7. G',
  ]);
});
