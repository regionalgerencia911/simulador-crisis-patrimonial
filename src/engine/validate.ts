import { getActions, getIntents } from './engine';
import type { Condition, Effect, Scenario } from './types';

/** Valida la estructura y referencias internas de un escenario (para escenarios importados por el instructor). */
export function validateScenario(input: unknown): { ok: true; scenario: Scenario } | { ok: false; errors: string[] } {
  const errors: string[] = [];
  const sc = input as Scenario;
  if (!sc || typeof sc !== 'object') return { ok: false, errors: ['El contenido no es un objeto JSON.'] };
  const req: (keyof Scenario)[] = ['id', 'code', 'name', 'risk', 'briefing', 'characters', 'facts', 'rules', 'events', 'criteria', 'criticalErrors', 'outcomes', 'escalation', 'initialRisk', 'durationMin'];
  req.forEach((k) => sc[k] === undefined && errors.push(`Falta el campo "${String(k)}".`));
  if (errors.length) return { ok: false, errors };
  if (!/^[a-z0-9-]{3,60}$/.test(sc.id)) errors.push('id: use minúsculas, números y guiones (3-60).');
  if (!Array.isArray(sc.characters) || sc.characters.length === 0) errors.push('Debe haber al menos un personaje.');
  if (!Array.isArray(sc.outcomes) || sc.outcomes.length === 0 || sc.outcomes[sc.outcomes.length - 1].when) errors.push('El último desenlace debe ser el predeterminado (sin "when").');
  if (!Array.isArray(sc.criticalErrors) || sc.criticalErrors.length === 0) errors.push('Defina al menos un error crítico con justificación.');

  const intents = new Set(getIntents(sc).map((i) => i.id));
  const actions = new Set(getActions(sc).map((a) => a.id));
  const facts = new Set((sc.facts ?? []).map((f) => f.id));
  const chars = new Set([...(sc.characters ?? []).map((c) => c.id), 'sistema']);
  const events = new Set((sc.events ?? []).map((e) => e.id));
  const arr = (v?: string | string[]) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
  const cond = (c: Condition | undefined, where: string) => {
    if (!c) return;
    arr(c.intent).forEach((i) => !intents.has(i) && errors.push(`${where}: intención desconocida "${i}".`));
    arr(c.fact).forEach((f) => !facts.has(f) && errors.push(`${where}: hecho desconocido "${f}".`));
    if (c.action && !actions.has(c.action)) errors.push(`${where}: acción desconocida "${c.action}".`);
    c.any?.forEach((x) => cond(x, where));
    c.all?.forEach((x) => cond(x, where));
  };
  const eff = (e: Effect, where: string) => {
    if (e.type === 'reveal' && !facts.has(e.fact)) errors.push(`${where}: hecho desconocido "${e.fact}".`);
    if ((e.type === 'say' || e.type === 'emotion' || e.type === 'disconnect' || e.type === 'reconnect') && !chars.has(e.character)) errors.push(`${where}: personaje desconocido "${e.character}".`);
    if (e.type === 'trigger' && !events.has(e.event)) errors.push(`${where}: evento desconocido "${e.event}".`);
  };
  (sc.rules ?? []).forEach((r) => {
    cond(r.when, `Regla ${r.id}`);
    r.effects.forEach((e) => eff(e, `Regla ${r.id}`));
  });
  (sc.events ?? []).forEach((ev) => {
    cond(ev.when, `Evento ${ev.id}`);
    ev.effects?.forEach((e) => eff(e, `Evento ${ev.id}`));
    if (ev.callFrom && !chars.has(ev.callFrom)) errors.push(`Evento ${ev.id}: personaje desconocido "${ev.callFrom}".`);
  });
  (sc.facts ?? []).forEach((f) => !chars.has(f.holder) && errors.push(`Hecho ${f.id}: titular desconocido "${f.holder}".`));
  getIntents(sc).forEach((i) =>
    i.patterns.forEach((p) => {
      try {
        new RegExp(p);
      } catch {
        errors.push(`Intención ${i.id}: patrón inválido "${p}".`);
      }
    }),
  );
  return errors.length ? { ok: false, errors: errors.slice(0, 30) } : { ok: true, scenario: { ...sc, playable: true } };
}
