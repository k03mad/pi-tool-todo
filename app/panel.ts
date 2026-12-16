import type {ExtensionContext} from '@earendil-works/pi-coding-agent';
import {
  mixColors,
  rgbColor,
  stripTerminalSequences,
  type TUI,
  truncateToWidth,
} from '@earendil-works/pi-tui';

import {lines, type Plan} from './plan.ts';

const key = 'todo-panel';

interface Panel {
  close: () => void;
  refresh: (ctx: ExtensionContext) => void;
}

const invalidate = (): void => {
  // Rows are rendered from the current plan; there is no cache to clear.
};

export default (getPlan: () => Plan): Panel => {
  let panel: {ui: ExtensionContext['ui']; tui: TUI} | undefined;

  const close = (): void => {
    panel?.ui.setWidget(key, undefined);
    panel = undefined;
  };

  const refresh = ({mode, ui}: ExtensionContext): void => {
    if (mode !== 'tui' || getPlan().steps.length === 0) {
      close();
      return;
    }

    if (panel) {
      panel.tui.requestRender();
      return;
    }

    // A zero-height widget owns the overlay without keeping a UI prompt open.
    ui.setWidget(key, tui => {
      panel = {ui, tui};

      const overlay = tui.showOverlay(
        {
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
        },
        {
          anchor: 'top-left',
          width: '100%',
          maxHeight: 6,
          nonCapturing: true,
          visible: (_width, height) => height >= 12,
        },
      );

      return {
        render: (): string[] => [],
        invalidate,
        dispose(): void {
          overlay.hide();
          panel = undefined;
        },
      };
    });
  };

  return {close, refresh};
};
