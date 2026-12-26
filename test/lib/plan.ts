import assert from 'node:assert/strict';
import {test} from 'node:test';

import {Check as check} from 'typebox/value';

import {isPlan, lines, parameters, update} from '../../app/lib/plan.ts';

const plan = {steps: ['Read', 'Edit', 'Check'], current: 2};

test('advances without changing the previous plan', () => {
  const next = update(plan, {current: 3});

  assert.deepEqual(next, {steps: ['Read', 'Edit', 'Check'], current: 3});
  assert.equal(plan.current, 2);
});

test('resets progress when replacing steps', () => {
  const next = update(plan, {current: 3});

  assert.deepEqual(update(next, {steps: ['Retry']}), {steps: ['Retry'], current: 1});
  assert.deepEqual(next.steps, ['Read', 'Edit', 'Check']);
});

test('finishing preserves the steps in history', () => {
  const done = update(plan, {done: true});

  assert.deepEqual(done, {steps: plan.steps, current: 4});
  assert.ok(isPlan(done));
});

test('cancelling clears the steps', () => {
  const cancelled = update(plan, {cancel: true});

  assert.deepEqual(cancelled, {steps: [], current: 1});
  assert.ok(isPlan(cancelled));
});

test('rejects a step beyond the plan', () => {
  assert.throws(() => update(plan, {current: 4}));
});

test('rejects finishing a cancelled plan', () => {
  const cancelled = update(plan, {cancel: true});

  assert.throws(() => update(cancelled, {done: true}));
});

test('rejects an empty update', () => {
  assert.throws(() => update(plan, {}));
});

test('rejects a replacement without steps', () => {
  assert.throws(() => update(plan, {steps: []}));
});

test('rejects advancing while finishing', () => {
  assert.throws(() => update(plan, {current: 1, done: true}));
});

test('rejects replacing steps while cancelling', () => {
  assert.throws(() => update(plan, {cancel: true, steps: ['Retry']}));
});

test('rejects advancing while cancelling', () => {
  assert.throws(() => update(plan, {cancel: true, current: 1}));
});

test('rejects finishing while cancelling', () => {
  assert.throws(() => update(plan, {cancel: true, done: true}));
});

test('accepts 30 steps of 200 characters in both inputs and saved plans', () => {
  const longest = 'a'.repeat(200);

  const steps = Array.from({length: 30}, () => longest);

  assert.ok(check(parameters, {steps}));
  assert.ok(isPlan({steps, current: 30}));
});

for (const [label, invalid] of [
  ['too many steps', Array.from({length: 31}, () => 'Read')],
  ['an oversized step', ['a'.repeat(201)]],
  ['a non-string step', [42]],
  ['a blank step', ['']],
] as const) {
  test(`rejects ${label} in both inputs and saved plans`, () => {
    assert.ok(!check(parameters, {steps: invalid}));
    assert.ok(!isPlan({steps: invalid, current: 1}));
  });
}

test('rejects an empty step list in the tool schema', () => {
  assert.ok(!check(parameters, {steps: []}));
});

test('rejects unexpected tool arguments', () => {
  assert.ok(!check(parameters, {current: 1, unexpected: true}));
});

for (const current of [0, -1, 1.5, '2', 5]) {
  test(`rejects saved plan with current=${JSON.stringify(current)}`, () => {
    assert.ok(!isPlan({...plan, current}));
  });
}

test('sanitizes new steps', () => {
  const steps = ['  \u001B[31mRead\u001B[0m\nfile\u202E  '];

  assert.deepEqual(update(plan, {steps}).steps, ['Read file']);
});

test('sanitizes restored steps before rendering', () => {
  const steps = ['  \u001B[31mRead\u001B[0m\nfile\u202E  '];

  assert.deepEqual(lines({steps, current: 1}), ['→ 1. Read file']);
});

test('rejects steps left blank after sanitization', () => {
  assert.throws(() => update(plan, {steps: [' \u200B\t']}));
});

test('follows the active step in compact mode', () => {
  const steps = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  const active = {steps, current: 3};

  assert.deepEqual(lines(active), ['✓ 2. B', '→ 3. C (3/7)', '○ 4. D', '○ 5. E', '○ 6. F']);
});

test('ends the compact view at the last step', () => {
  const steps = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];

  assert.deepEqual(lines({steps, current: 7}), ['✓ 6. F', '→ 7. G']);
});

test('shows every step in expanded mode', () => {
  const steps = ['A', 'B', 'C', 'D', 'E', 'F', 'G'];
  const active = {steps, current: 3};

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
