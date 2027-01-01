import assert from 'node:assert/strict';
import {test} from 'node:test';

import type {
  ExtensionAPI,
  ExtensionContext,
  ExtensionToolContext,
  Theme,
  ToolDefinition,
} from '@earendil-works/pi-coding-agent';
import {
  stripTerminalSequences,
  type Terminal,
  type TUI,
  TuiMainScreen,
} from '@earendil-works/pi-tui';
import type {Static} from 'typebox';

import todo from '../app/index.ts';
import type {parameters, Plan} from '../app/lib/plan.ts';

type Todo = ToolDefinition<typeof parameters, {plan: Plan}>;
type Handler = (event: unknown, ctx: ExtensionContext) => void;
type Result = Awaited<ReturnType<Todo['execute']>>;

interface Session {
  tool: Todo;
  run: (params: Static<typeof parameters>, signal?: AbortSignal) => Promise<Result>;
  emit: (type: string, branch?: unknown[]) => void;
}

const setup = (ui?: ExtensionContext['ui']): Session => {
  const handlers = new Map<string, Handler>();
  const tools: Todo[] = [];

  todo({
    on(type: string, handler: Handler): void {
      handlers.set(type, handler);
    },
    registerTool(tool: Todo): void {
      tools.push(tool);
    },
  } as ExtensionAPI);

  const [tool] = tools;
  assert.equal(tool?.name, 'todo');
  let branch: unknown[] = [];

  const ctx = {
    mode: ui ? 'tui' : 'print',
    ui,
    sessionManager: {getBranch: () => branch},
  } as ExtensionToolContext;

  return {
    tool,
    emit(type, entries = []): void {
      branch = entries;
      const handler = handlers.get(type);
      assert.ok(handler);
      handler({type}, ctx);
    },
    async run(params, signal): Promise<Result> {
      return await tool.execute('id', params, signal, undefined, ctx);
    },
  };
};

const entry = (plan: unknown, toolName = 'todo', isError = false): unknown => ({
  type: 'message',
  message: {role: 'toolResult', toolName, isError, details: {plan}},
});

test('restores only the latest valid plan on startup', async () => {
  const {run, emit} = setup();
  const first = {steps: ['Old'], current: 1};
  const saved = {steps: ['Read', 'Edit'], current: 1};

  emit('session_start', [
    entry(first),
    entry(saved),
    entry(first, 'other'),
    entry(first, 'todo', true),
    entry({}),
    {type: 'message', message: {role: 'toolResult', toolName: 'todo', isError: false}},
  ]);

  const advanced = await run({current: 2});

  assert.deepEqual(advanced.details.plan, {...saved, current: 2});
  assert.deepEqual(advanced.content, [{type: 'text', text: 'Plan step 2/2: Edit'}]);
});

test('switches to the selected branch before finishing', async () => {
  const {run, emit} = setup();
  const first = {steps: ['Old'], current: 1};
  const saved = {steps: ['Read', 'Edit'], current: 1};

  emit('session_start', [
    entry(first),
    entry(saved),
    entry(first, 'other'),
    entry(first, 'todo', true),
    entry({}),
    {type: 'message', message: {role: 'toolResult', toolName: 'todo', isError: false}},
  ]);

  emit('session_tree', [entry(first)]);

  const done = await run({done: true});

  assert.deepEqual(done.details.plan, {...first, current: 2});
  assert.deepEqual(done.content, [{type: 'text', text: 'Plan completed.'}]);
});

test('clears the previous plan on an empty branch', async () => {
  const {run, emit} = setup();
  const first = {steps: ['Old'], current: 1};
  const saved = {steps: ['Read', 'Edit'], current: 1};

  emit('session_start', [
    entry(first),
    entry(saved),
    entry(first, 'other'),
    entry(first, 'todo', true),
    entry({}),
    {type: 'message', message: {role: 'toolResult', toolName: 'todo', isError: false}},
  ]);

  emit('session_tree', []);

  await assert.rejects(run({current: 1}), /within the plan/u);
});

test('restores a plan saved before context compaction', async () => {
  const {run, emit} = setup();
  const saved = {steps: ['Read', 'Edit', 'Check'], current: 2};
  emit('session_start', [entry(saved), {type: 'compaction', summary: 'Read complete'}]);

  const advanced = await run({current: 3});

  assert.deepEqual(advanced.details.plan, {...saved, current: 3});
});

test('a saved cancellation prevents an earlier plan from reappearing on resume', async () => {
  const {run, emit} = setup();
  const active = await run({steps: ['Read', 'Edit']});

  const cancelled = await run({cancel: true});

  assert.deepEqual(cancelled.content, [{type: 'text', text: 'Plan cancelled.'}]);

  emit('session_start', [entry(active.details.plan), entry(cancelled.details.plan)]);

  await assert.rejects(run({current: 2}), /within the plan/u);
});

const setupScreen = (): Session & {tui: TuiMainScreen} => {
  const terminal = {rows: 24, columns: 80, hideCursor: (): void => undefined};
  const tui = new TuiMainScreen(terminal as Terminal);
  tui.requestRender = (): void => undefined;
  let widget: {dispose: () => void} | undefined;

  const session = setup({
    setWidget(_key: string, create?: (screen: TUI) => typeof widget): void {
      widget?.dispose();
      widget = create?.(tui);
    },
  } as ExtensionContext['ui']);

  return {...session, tui};
};

test('shows only active plans when switching branches', async () => {
  const {run, emit, tui} = setupScreen();

  const active = await run({steps: ['Read']});

  assert.ok(tui.hasOverlay());

  const done = await run({done: true});

  assert.ok(!tui.hasOverlay());

  emit('session_start', [entry(active.details.plan), entry(done.details.plan)]);

  assert.ok(!tui.hasOverlay());

  emit('session_tree', [entry(active.details.plan)]);

  assert.ok(tui.hasOverlay());
});

test('hides the widget on shutdown', async () => {
  const {run, emit, tui} = setupScreen();
  await run({steps: ['Read']});

  emit('session_shutdown');

  assert.ok(!tui.hasOverlay());
});

test('cancelling hides the panel and starting a new plan brings it back', async () => {
  const {run, tui} = setupScreen();

  await run({steps: ['Read']});

  assert.ok(tui.hasOverlay());

  await run({cancel: true});

  assert.ok(!tui.hasOverlay());

  await run({steps: ['Retry']});

  assert.ok(tui.hasOverlay());
});

test('starts at step one after completion', async () => {
  const {run} = setup();

  await run({steps: ['Read', 'Edit'], current: 2});
  await run({done: true});

  const next = await run({steps: ['Check', 'Publish']});

  assert.deepEqual(next.details.plan, {steps: ['Check', 'Publish'], current: 1});
});

test('starts at step one after cancellation', async () => {
  const {run} = setup();

  await run({steps: ['Read', 'Edit'], current: 2});
  await run({cancel: true});

  const retry = await run({steps: ['Retry']});

  assert.deepEqual(retry.details.plan, {steps: ['Retry'], current: 1});
});

test('a rejected replacement leaves the previous plan usable', async () => {
  const {run} = setup();

  await run({steps: ['Read', 'Edit']});

  await assert.rejects(run({steps: ['Invalid'], current: 2}), /within the plan/u);

  const advanced = await run({current: 2});

  assert.deepEqual(advanced.details.plan, {steps: ['Read', 'Edit'], current: 2});
});

test('extension instances keep independent plans', async () => {
  const first = setup();
  const second = setup();
  await first.run({steps: ['Read', 'Edit']});
  await second.run({steps: ['Build']});

  const advanced = await first.run({current: 2});

  assert.deepEqual(advanced.details.plan, {steps: ['Read', 'Edit'], current: 2});

  const done = await second.run({done: true});

  assert.deepEqual(done.details.plan, {steps: ['Build'], current: 2});
});

test('an aborted call leaves the current plan intact', async () => {
  const {run} = setup();

  await run({steps: ['Read', 'Edit']});

  await assert.rejects(run({cancel: true}, AbortSignal.abort()), {name: 'AbortError'});

  const advanced = await run({current: 2});

  assert.deepEqual(advanced.details.plan.steps, ['Read', 'Edit']);
});

const renderer = (): {
  run: Session['run'];
  render: (result: Result, expanded?: boolean) => string[];
  context: Parameters<NonNullable<Todo['renderResult']>>[3];
  renderCall: NonNullable<Todo['renderCall']>;
  theme: Theme;
} => {
  const {tool, run} = setup();

  const {renderCall, renderResult} = tool;

  assert.ok(renderCall && renderResult);

  const context = {isError: false, isPartial: false} as Parameters<typeof renderResult>[3];

  const theme = {
    fg: (_color: string, text: string) => text,
    bold: (text: string) => text,
  } as Theme;

  const render = (result: Result, expanded = false): string[] => {
    context.expanded = expanded;

    return [
      ...renderCall({}, theme, context).render(40),
      ...renderResult(result, {expanded, isPartial: false}, theme, context).render(40),
    ].map(row => stripTerminalSequences(row).trimEnd());
  };

  return {render, run, context, renderCall, theme};
};

test('labels a pending todo call', () => {
  const {context, renderCall, theme} = renderer();
  context.isPartial = true;

  assert.equal(renderCall({}, theme, context).render(40).join('').trim(), 'todo');
});

test('keeps a long step on one line when collapsed', async () => {
  const {render, run} = renderer();
  const active = await run({steps: ['Implement the password reset endpoint']});

  assert.deepEqual(render(active), ['todo → 1. Implement the password rese...']);
});

test('renders the original snapshot after completion', async () => {
  const {render, run} = renderer();
  const active = await run({steps: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], current: 3});

  await run({done: true});

  assert.deepEqual(render(active), ['todo → 3. C (3/7)']);

  assert.deepEqual(render(active, true), [
    'todo',
    '',
    '✓ 1. A',
    '✓ 2. B',
    '→ 3. C',
    '○ 4. D',
    '○ 5. E',
    '○ 6. F',
    '○ 7. G',
  ]);
});

test('shows the final step for a completed plan', async () => {
  const {render, run} = renderer();
  await run({steps: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], current: 3});
  const done = await run({done: true});

  assert.deepEqual(render(done), ['todo ✓ 7. G']);
});

test('labels a cancelled plan', async () => {
  const {render, run} = renderer();

  await run({steps: ['Read']});

  assert.deepEqual(render(await run({cancel: true})), ['todo Plan cancelled']);
});

test('falls back to text for an invalid snapshot', async () => {
  const {render, run} = renderer();
  const active = await run({steps: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], current: 3});
  const invalid = {...active, details: {plan: {...active.details.plan, current: 0}}};

  assert.deepEqual(render(invalid), ['todo', '', 'Plan step 3/7: C']);
});

test('shows the failure instead of the snapshot', async () => {
  const {render, run, context} = renderer();
  const active = await run({steps: ['A', 'B', 'C', 'D', 'E', 'F', 'G'], current: 3});

  context.isError = true;
  const failed: Result = {...active, content: [{type: 'text', text: 'Failed'}]};

  assert.deepEqual(render(failed), ['todo', '', 'Failed']);
});
