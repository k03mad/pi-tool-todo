import type {ExtensionAPI, ExtensionContext} from '@earendil-works/pi-coding-agent';
import {Text} from '@earendil-works/pi-tui';

import createPanel from './app/panel.ts';
import {isPlan, lines, parameters, type Plan, update} from './app/plan.ts';

export default (pi: ExtensionAPI): void => {
  let plan: Plan = {steps: [], current: 1};
  let restoreContext = false;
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

    restoreContext = plan.steps.length > 0;
    panel.refresh(ctx);
  };

  const contextMessage = (): Parameters<ExtensionAPI['sendMessage']>[0] => ({
    customType: 'todo-plan',
    details: {summary: false},
    content: `Current todo plan (current is 1-based; earlier steps are complete): ${JSON.stringify(plan)}`,
    display: false,
  });

  pi.on('session_start', restore);
  pi.on('session_tree', restore);
  pi.on('session_shutdown', panel.close);

  pi.on('before_agent_start', () => {
    if (!restoreContext) {
      return;
    }

    restoreContext = false;
    return {message: contextMessage()};
  });

  pi.on('session_compact', () => {
    if (plan.steps.length > 0) {
      pi.sendMessage(contextMessage(), {triggerTurn: false});
      restoreContext = false;
    }
  });

  pi.registerTool<typeof parameters, {plan: Plan}>({
    name: 'todo',
    label: 'Plan',
    description:
      'Update the visible sequential task plan. Set steps to create/replace it (empty clears); current is a 1-based active step and marks earlier steps complete; done:true completes all. Without steps, update the existing plan. Use only one of current or done.',
    promptSnippet: 'Maintain a compact visible plan for multi-step tasks.',
    promptGuidelines: [
      'Use todo before lengthy multi-step work: create 3–7 short steps in the user’s language. Skip planning for simple questions. Update todo only when the stage changes, not after every tool call.',
      'Use todo with only current to advance; use done:true only after all work is complete. Keep unfinished work pending when blocked or interrupted. Revise steps if the plan changes; clear a stale unrelated plan with steps:[].',
    ],
    exposure: 'model-only',
    executionMode: 'sequential',
    parameters,
    execute(_id, params, signal, _onUpdate, ctx) {
      signal?.throwIfAborted();
      plan = update(plan, params);
      restoreContext = false;
      panel.refresh(ctx);

      return Promise.resolve({content: [{type: 'text', text: 'OK'}], details: {plan}});
    },
    renderCall(_args, theme) {
      return new Text(theme.fg('dim', 'todo'), 0, 0);
    },
    renderResult(result, {expanded}, theme) {
      const saved = result.details?.plan;

      if (!isPlan(saved)) {
        const error = result.content
          .filter(part => part.type === 'text')
          .map(part => part.text)
          .join('\n');

        return new Text(theme.fg('dim', error), 0, 0);
      }

      const visible = lines(saved, expanded);
      const summary = visible.find(line => line.startsWith('→')) ?? visible.at(-1);
      const text = expanded ? visible.join('\n') : summary;

      return new Text(theme.fg('dim', text || 'Plan cleared'), 0, 0);
    },
  });
};
