import type {ExtensionAPI, ExtensionContext, Theme} from '@earendil-works/pi-coding-agent';
import {Text, TruncatedText} from '@earendil-works/pi-tui';

import createPanel from './lib/panel.ts';
import {isPlan, lines, parameters, type Plan, update} from './lib/plan.ts';

const title = (theme: Theme): string => theme.fg('toolTitle', theme.bold('todo'));

export default (pi: ExtensionAPI): void => {
  let plan: Plan = {steps: [], current: 1};
  const panel = createPanel(() => plan);

  const restore = (_event: unknown, ctx: ExtensionContext): void => {
    plan = {steps: [], current: 1};

    for (const entry of ctx.sessionManager.getBranch()) {
      if (entry.type !== 'message') {
        continue;
      }

      const {message} = entry;

      if (message.role === 'toolResult' && message.toolName === 'todo' && !message.isError) {
        const {plan: saved} = (message.details ?? {}) as {plan?: unknown};

        if (isPlan(saved)) {
          plan = saved;
        }
      }
    }

    panel.refresh(ctx);
  };

  pi.on('session_start', restore);
  pi.on('session_tree', restore);
  pi.on('session_shutdown', panel.close);

  pi.registerTool<typeof parameters, {plan: Plan}>({
    name: 'todo',
    label: 'Plan',
    description:
      'Create or replace a plan with steps. Set current (1-based) to check off prior steps, done:true to finish or cancel:true alone to discard the plan.',
    promptSnippet: 'Track progress on multi-step tasks',
    promptGuidelines: [
      "Use todo for complex work, typically 3–7 short steps in the user's language.",
      'Update todo immediately after each step; never batch completions. If all work is already complete, call done:true directly without advancing current.',
      'If you need user input, ask and wait without advancing or finishing todo.',
    ],
    exposure: 'model-only',
    executionMode: 'sequential',
    parameters,
    execute(_id, params, signal, _onUpdate, ctx) {
      signal?.throwIfAborted();
      plan = update(plan, params);
      panel.refresh(ctx);

      const next = plan.steps[plan.current - 1];
      let summary = params.cancel ? 'Plan cancelled.' : 'Plan completed.';

      if (next) {
        summary = `Plan step ${plan.current}/${plan.steps.length}: ${next}`;
      }

      return Promise.resolve({
        content: [{type: 'text', text: summary}],
        details: {plan},
      });
    },
    renderCall(_args, theme, {isPartial}) {
      return new Text(isPartial ? title(theme) : '', 0, 0);
    },
    renderResult(result, {expanded}, theme, {isError}) {
      const saved = result.details?.plan;

      if (isError || !isPlan(saved)) {
        const output = result.content
          .filter(part => part.type === 'text')
          .map(part => part.text)
          .join('\n');

        const text = theme.fg(isError ? 'error' : 'toolOutput', output);

        return new Text(`${title(theme)}\n\n${text}`, 0, 0);
      }

      const visible = lines(saved, expanded);
      const summary = visible.find(line => line.startsWith('→')) ?? visible.at(-1);
      const text = expanded ? visible.join('\n') : summary;

      const output = theme.fg('toolOutput', text || 'Plan cancelled');

      return expanded
        ? new Text(`${title(theme)}\n\n${output}`, 0, 0)
        : new TruncatedText(`${title(theme)} ${output}`);
    },
  });
};
