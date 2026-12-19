import {stripTerminalSequences} from '@earendil-works/pi-tui';
import {type Static, Type} from 'typebox';

const maxSteps = 30;
const maxLength = 200;

export const parameters = Type.Object(
  {
    steps: Type.Optional(
      Type.Array(Type.String({minLength: 1, maxLength}), {minItems: 1, maxItems: maxSteps}),
    ),
    current: Type.Optional(Type.Integer({minimum: 1})),
    done: Type.Optional(Type.Literal(true)),
    cancel: Type.Optional(Type.Literal(true)),
  },
  {additionalProperties: false},
);

export interface Plan {
  steps: string[];
  current: number;
}

const plain = (text: string): string =>
  stripTerminalSequences(text)
    .replaceAll(/[\r\n\t\u2028\u2029]/gu, ' ')
    .replaceAll(/[\p{Cc}\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu, '')
    .trim();

export const isPlan = (value: unknown): value is Plan => {
  if (!value || typeof value !== 'object' || !('steps' in value) || !('current' in value)) {
    return false;
  }

  const {steps, current} = value;

  return (
    Array.isArray(steps) &&
    steps.length <= maxSteps &&
    steps.every(step => typeof step === 'string' && step.length <= maxLength && plain(step)) &&
    typeof current === 'number' &&
    Number.isInteger(current) &&
    current >= 1 &&
    current <= steps.length + 1
  );
};

export const update = (plan: Plan, params: Static<typeof parameters>): Plan => {
  const {steps, current, done, cancel} = params;

  if (cancel) {
    if (steps !== undefined || current !== undefined || done) {
      throw new Error('Use cancel:true on its own.');
    }

    return {steps: [], current: 1};
  }

  if ((!steps && current === undefined && !done) || (current !== undefined && done)) {
    throw new Error(
      'Provide steps, current, done:true or cancel:true; current and done are mutually exclusive.',
    );
  }

  const next = steps?.map(step => plain(step)) ?? plan.steps;
  const result = {steps: next, current: done ? next.length + 1 : (current ?? 1)};

  if (!isPlan(result) || next.length === 0 || (!done && result.current > next.length)) {
    throw new Error(
      'Provide non-blank steps and a current step within the plan; use done:true to finish.',
    );
  }

  return result;
};

export const lines = ({steps, current}: Plan, full = false): string[] => {
  const start = full ? 0 : Math.max(0, current - 2);
  const end = full ? steps.length : start + 5;

  return steps.slice(start, end).map((step, offset) => {
    const number = start + offset + 1;
    const active = number === current;
    const inactive = number < current ? '✓' : '○';
    const marker = active ? '→' : inactive;
    const progress = active && end < steps.length ? ` (${current}/${steps.length})` : '';

    return `${marker} ${number}. ${plain(step)}${progress}`;
  });
};
