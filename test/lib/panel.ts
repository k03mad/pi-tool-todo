import assert from 'node:assert/strict';
import {mock, test} from 'node:test';

import type {ExtensionContext, Theme} from '@earendil-works/pi-coding-agent';
import {
  HStack,
  ScrollView,
  type Terminal,
  Text,
  type TUI,
  TuiAltScreen,
  TuiMainScreen,
  VStack,
} from '@earendil-works/pi-tui';

import createPanel from '../../app/lib/panel.ts';

type Widget = Parameters<ExtensionContext['ui']['setWidget']>[1];

const context = (tui: TUI): ExtensionContext => {
  const theme = {fg: (_color: string, text: string) => text} as Theme;
  let widget: ReturnType<NonNullable<Widget>> | undefined;

  return {
    mode: 'tui',
    ui: {
      theme,
      setWidget(_key: string, create: Widget): void {
        widget?.dispose?.();
        widget = create?.(tui, theme);

        if (widget) {
          widget.invalidate();
          assert.deepEqual(widget.render(80), []);
        }
      },
    },
  } as ExtensionContext;
};

test('updates the existing overlay with clipped steps', t => {
  const terminal = {rows: 12, columns: 80, hideCursor: (): void => undefined};
  const tui = new TuiMainScreen(terminal as Terminal);
  const redraw = mock.fn();
  tui.requestRender = redraw;
  const overlay = t.mock.method(tui, 'showOverlay');
  const ctx = context(tui);
  const plan = {steps: ['Read', 'Edit', 'Check'], current: 1};
  const panel = createPanel(() => plan);
  panel.refresh(ctx);
  redraw.mock.resetCalls();
  plan.current = 2;

  panel.refresh(ctx);

  assert.equal(redraw.mock.callCount(), 1);
  assert.equal(overlay.mock.callCount(), 1);

  const component = overlay.mock.calls[0]?.arguments[0];

  assert.ok(component);
  assert.deepEqual(component.render(10), [' ✓ 1. Read', ' → 2. Edit', ' ○ 3. Che…', '          ']);
});

test('hides the overlay below the minimum height', () => {
  const terminal = {rows: 12, columns: 80, hideCursor: (): void => undefined};
  const tui = new TuiMainScreen(terminal as Terminal);
  const redraw = mock.fn();
  tui.requestRender = redraw;
  const ctx = context(tui);
  const plan = {steps: ['Read', 'Edit', 'Check'], current: 1};
  const panel = createPanel(() => plan);
  panel.refresh(ctx);

  terminal.rows = 11;

  assert.ok(!tui.hasOverlay());

  terminal.rows = 12;

  assert.ok(tui.hasOverlay());
});

test('hides the panel on completion', () => {
  const terminal = {rows: 12, columns: 80, hideCursor: (): void => undefined};
  const tui = new TuiMainScreen(terminal as Terminal);
  const redraw = mock.fn();
  tui.requestRender = redraw;
  const ctx = context(tui);
  const plan = {steps: ['Read', 'Edit', 'Check'], current: 1};
  const panel = createPanel(() => plan);
  panel.refresh(ctx);
  plan.current = 4;

  panel.refresh(ctx);

  assert.ok(!tui.hasOverlay());
});

test('mounts above the fullscreen transcript and leaves it intact on close', () => {
  const tui = new TuiAltScreen({} as Terminal);
  tui.requestRender = mock.fn();
  const chat = new ScrollView(new Text('Chat', 0, 0), {primary: true});
  const stack = new VStack([chat]);
  tui.setLayoutRoot(new HStack([new Text('Sidebar'), stack]));
  const panel = createPanel(() => ({steps: ['Read'], current: 1}));

  panel.refresh(context(tui));

  assert.deepEqual(stack.render(10), [' → 1. Read', '          ', 'Chat      ']);

  panel.close();

  assert.deepEqual(stack.render(10), ['Chat      ']);
});

test('falls back to an overlay if the fullscreen layout has no primary transcript', () => {
  const terminal = {rows: 24, columns: 80, hideCursor: (): void => undefined};
  const tui = new TuiAltScreen(terminal as Terminal);
  tui.requestRender = mock.fn();
  const sidebar = new ScrollView(new Text('Sidebar'));
  const stack = new VStack([sidebar]);
  tui.setLayoutRoot(stack);
  const panel = createPanel(() => ({steps: ['Read'], current: 1}));

  panel.refresh(context(tui));

  assert.ok(tui.hasOverlay());
  assert.deepEqual(stack.children, [sidebar]);

  panel.close();

  assert.ok(!tui.hasOverlay());
});
