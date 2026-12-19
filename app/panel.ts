import type {ExtensionContext} from '@earendil-works/pi-coding-agent';
import {
  type Component,
  HStack,
  isViewportTUI,
  mixColors,
  rgbColor,
  ScrollView,
  stripTerminalSequences,
  type TUI,
  truncateToWidth,
  VStack,
} from '@earendil-works/pi-tui';

import {lines, type Plan} from './plan.ts';

const key = 'todo-panel';

interface Panel {
  close: () => void;
  refresh: (ctx: ExtensionContext) => void;
}

const transcriptStack = (root: Component | undefined): VStack | undefined => {
  if (!(root instanceof VStack || root instanceof HStack)) {
    return;
  }

  const first = root.children[0];

  if (root instanceof VStack && first instanceof ScrollView && first.primary) {
    return root;
  }

  for (const child of root.children) {
    const stack = transcriptStack(child);

    if (stack) {
      return stack;
    }
  }

  return undefined;
};

const invalidate = (): void => {
  // rows are rendered from the current plan; there is no cache to clear
};

const mount = (tui: TUI, component: Component): (() => void) => {
  if (isViewportTUI(tui)) {
    const stack = transcriptStack((tui as TUI & {layoutRoot?: Component}).layoutRoot);

    // Pi exposes append/remove but no prepend. Keep the stack and its layout entries in sync
    if (stack && stack['entries']?.[0]?.component === stack.children[0]) {
      stack.children.unshift(component);
      stack['entries'].unshift({component, visible: ({height}) => height >= 12});
      // oxlint-disable-next-line unicorn/prefer-dom-node-remove -- Pi stack, not a DOM node
      return () => stack.removeChild(component);
    }
  }

  // regular mode has no fixed transcript viewport
  const overlay = tui.showOverlay(component, {
    anchor: 'top-left',
    width: '100%',
    maxHeight: 6,
    nonCapturing: true,
    visible: (_width, height) => height >= 12,
  });

  return () => overlay.hide();
};

export default (getPlan: () => Plan): Panel => {
  let panel: {ui: ExtensionContext['ui']; tui: TUI} | undefined;

  const close = (): void => {
    panel?.ui.setWidget(key, undefined);
    panel = undefined;
  };

  const refresh = ({mode, ui}: ExtensionContext): void => {
    const {current, steps} = getPlan();

    if (mode !== 'tui' || current > steps.length) {
      close();
      return;
    }

    if (panel) {
      panel.tui.requestRender();
      return;
    }

    ui.setWidget(key, tui => {
      panel = {ui, tui};

      const unmount = mount(tui, {
        invalidate,
        render(width) {
          const {theme} = ui;

          const bg =
            theme.appearance === 'dark'
              ? mixColors(theme.colors.toolPendingBg, rgbColor(0, 0, 0), 0.2, 'srgb')
              : 'toolPendingBg';

          const rows = lines(getPlan()).map(line => {
            const inactive = line.startsWith('✓') ? 'success' : 'muted';
            const color = line.startsWith('→') ? 'warning' : inactive;
            const text = truncateToWidth(` ${line}`, width, '…', true);

            return theme.style(stripTerminalSequences(text), {fg: color, bg});
          });

          return [...rows, ' '.repeat(width)];
        },
      });

      return {
        render: (): string[] => [],
        invalidate,
        dispose(): void {
          unmount();
          panel = undefined;
        },
      };
    });
  };

  return {close, refresh};
};
