import type { Condition, Effect, Rule } from '../engine/types';

export const say = (character: string, text: string): Effect => ({ type: 'say', character, text });
export const reveal = (fact: string): Effect => ({ type: 'reveal', fact });
export const flag = (f: string): Effect => ({ type: 'set', flag: f });
export const risk = (delta: number): Effect => ({ type: 'risk', delta });
export const trigger = (event: string): Effect => ({ type: 'trigger', event });
export const note = (text: string, severity: 'info' | 'riesgo' | 'critico' = 'info'): Effect => ({ type: 'note', text, severity });

/** Regla de pregunta → respuesta con revelación de un hecho. */
export function ask(id: string, intent: string | string[], character: string, text: string, opts: { fact?: string; repeat?: string; when?: Condition; extra?: Effect[] } = {}): Rule {
  return {
    id,
    when: { intent, ...(opts.when ?? {}) },
    effects: [...(opts.fact ? [reveal(opts.fact)] : []), say(character, text), ...(opts.extra ?? [])],
    repeatLine: opts.repeat ? { character, text: opts.repeat } : undefined,
  };
}

/** Regla de acción → efectos. */
export function onAction(id: string, action: string, effects: Effect[], when: Condition = {}): Rule {
  return { id, when: { action, ...when }, effects };
}
