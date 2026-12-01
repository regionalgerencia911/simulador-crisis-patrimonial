import { COMMON_ACTIONS, COMMON_INTENTS } from './library';
import type {
  ActionDef,
  Check,
  Condition,
  Difficulty,
  Effect,
  Emotion,
  IntentDef,
  Reply,
  Rule,
  Scenario,
  ScenarioEvent,
  SessionConfig,
  SessionState,
  StepResult,
  TimelineEntry,
} from './types';

// ───────────────────────── Utilidades ─────────────────────────

export function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[¿?¡!.,;:"()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Factor de tiempo por dificultad: en avanzado los eventos llegan antes y las ventanas son más estrictas. */
export const TIME_FACTOR: Record<Difficulty, number> = { basico: 1.4, intermedio: 1, avanzado: 0.8 };

const asArray = <T,>(v: T | T[] | undefined): T[] => (v === undefined ? [] : Array.isArray(v) ? v : [v]);

export function getIntents(scenario: Scenario): IntentDef[] {
  const own = scenario.intents ?? [];
  const ownIds = new Set(own.map((i) => i.id));
  return [...COMMON_INTENTS.filter((i) => !ownIds.has(i.id)), ...own];
}

export function getActions(scenario: Scenario): ActionDef[] {
  const own = scenario.actions ?? [];
  const ownIds = new Set(own.map((a) => a.id));
  return [...COMMON_ACTIONS.filter((a) => !ownIds.has(a.id)), ...own];
}

export function intentLabel(scenario: Scenario, id: string): string {
  return getIntents(scenario).find((i) => i.id === id)?.label ?? id;
}

/** Clasificador heurístico (modo demostración / respaldo si la IA no responde). */
export function classifyHeuristic(text: string, intents: IntentDef[]): string[] {
  const n = normalize(text);
  if (!n) return [];
  const found: string[] = [];
  for (const intent of intents) {
    if (intent.patterns.some((p) => new RegExp(p).test(n))) found.push(intent.id);
  }
  return found;
}

const clone = <T,>(v: T): T => JSON.parse(JSON.stringify(v));

// ───────────────────────── Creación ─────────────────────────

export function createSession(scenario: Scenario, config: SessionConfig, nowMs: number): SessionState {
  const initial = scenario.characters.find((c) => c.initial) ?? scenario.characters[0];
  const emotions: Record<string, Emotion> = {};
  scenario.characters.forEach((c) => (emotions[c.id] = c.initialEmotion));
  return {
    scenarioId: scenario.id,
    scenarioVersion: scenario.version,
    config,
    startedAt: nowMs,
    elapsed: 0,
    status: 'activa',
    activeCharacter: '',
    pendingCalls: [initial.id],
    disconnected: [],
    emotions,
    flags: [...(scenario.initialFlags ?? [])],
    risk: scenario.initialRisk,
    revealed: {},
    firedRules: [],
    firedEvents: [],
    intentsSeen: {},
    actionsDone: {},
    improperIntents: [],
    unanswered: 0,
    fallbackIdx: {},
    timeline: [{ t: 0, kind: 'system', text: `Inicio de simulación: ${scenario.name}`, severity: 'info' }],
  };
}

// ───────────────────────── Contexto de paso ─────────────────────────

interface StepCtx {
  scenario: Scenario;
  state: SessionState;
  t: number;
  intents: string[];
  action?: string;
  replies: Map<string, Reply>;
  entries: TimelineEntry[];
}

function elapsedAt(state: SessionState, nowMs: number): number {
  return Math.max(state.elapsed, Math.round((nowMs - state.startedAt) / 1000));
}

function push(ctx: StepCtx, entry: TimelineEntry) {
  ctx.state.timeline.push(entry);
  ctx.entries.push(entry);
}

function replyFor(ctx: StepCtx, character: string): Reply {
  let r = ctx.replies.get(character);
  if (!r) {
    r = { character, lines: [], emotion: ctx.state.emotions[character] ?? 'nervioso', newFacts: [], isFallback: false };
    ctx.replies.set(character, r);
  }
  return r;
}

/** Personaje implícito de una regla (quien responde): primer `say` o titular del primer hecho revelado. */
function ruleCharacter(rule: Rule, scenario: Scenario): string | undefined {
  for (const e of rule.effects) {
    if (e.type === 'say') return e.character;
    if (e.type === 'reveal') return scenario.facts.find((f) => f.id === e.fact)?.holder;
  }
  return undefined;
}

export function matchCondition(cond: Condition, ctx: Pick<StepCtx, 'state' | 'scenario' | 'intents' | 'action' | 't'>): boolean {
  const { state } = ctx;
  if (cond.intent !== undefined && !asArray(cond.intent).some((i) => ctx.intents.includes(i))) return false;
  if (cond.action !== undefined && ctx.action !== cond.action) return false;
  if (cond.flag !== undefined && !asArray(cond.flag).every((f) => state.flags.includes(f))) return false;
  if (cond.notFlag !== undefined && asArray(cond.notFlag).some((f) => state.flags.includes(f))) return false;
  if (cond.fact !== undefined && !asArray(cond.fact).every((f) => state.revealed[f] !== undefined)) return false;
  if (cond.minElapsed !== undefined && ctx.t < cond.minElapsed * TIME_FACTOR[state.config.difficulty]) return false;
  if (cond.maxElapsed !== undefined && ctx.t > cond.maxElapsed * TIME_FACTOR[state.config.difficulty]) return false;
  if (cond.minRisk !== undefined && state.risk < cond.minRisk) return false;
  if (cond.character !== undefined && state.activeCharacter !== cond.character) return false;
  if (cond.difficulty !== undefined && !cond.difficulty.includes(state.config.difficulty)) return false;
  if (cond.all && !cond.all.every((c) => matchCondition(c, ctx))) return false;
  if (cond.any && !cond.any.some((c) => matchCondition(c, ctx))) return false;
  return true;
}

function applyEffects(effects: Effect[], ctx: StepCtx) {
  const { state, scenario, t } = ctx;
  for (const e of effects) {
    switch (e.type) {
      case 'reveal': {
        if (state.revealed[e.fact] !== undefined) break;
        const fact = scenario.facts.find((f) => f.id === e.fact);
        if (!fact) break;
        state.revealed[e.fact] = t;
        push(ctx, { t, kind: 'reveal', fact: fact.id, label: fact.label });
        replyFor(ctx, fact.holder).newFacts.push(fact.id);
        break;
      }
      case 'say': {
        if (state.disconnected.includes(e.character)) break;
        replyFor(ctx, e.character).lines.push(e.text);
        break;
      }
      case 'set':
        if (e.value === false) state.flags = state.flags.filter((f) => f !== e.flag);
        else if (!state.flags.includes(e.flag)) state.flags.push(e.flag);
        break;
      case 'risk':
        state.risk = Math.max(0, Math.min(100, state.risk + e.delta));
        break;
      case 'emotion':
        state.emotions[e.character] = e.value;
        replyFor(ctx, e.character).emotion = e.value;
        break;
      case 'trigger': {
        const ev = scenario.events.find((x) => x.id === e.event);
        if (ev) fireEvent(ev, ctx);
        break;
      }
      case 'disconnect':
        if (!state.disconnected.includes(e.character)) state.disconnected.push(e.character);
        push(ctx, { t, kind: 'system', text: `Se perdió la comunicación con ${charName(scenario, e.character)}.`, severity: 'riesgo' });
        break;
      case 'reconnect':
        state.disconnected = state.disconnected.filter((c) => c !== e.character);
        push(ctx, { t, kind: 'system', text: `Comunicación restablecida con ${charName(scenario, e.character)}.`, severity: 'info' });
        break;
      case 'note':
        push(ctx, { t, kind: 'system', text: e.text, severity: e.severity ?? 'info' });
        break;
      case 'end':
        if (e.outcome) state.outcome = e.outcome;
        state.endReason = e.reason;
        if (!state.flags.includes('__fin')) state.flags.push('__fin');
        break;
    }
  }
}

export function charName(scenario: Scenario, id: string): string {
  return scenario.characters.find((c) => c.id === id)?.name ?? id;
}

function fireEvent(ev: ScenarioEvent, ctx: StepCtx) {
  const { state } = ctx;
  if (state.firedEvents.includes(ev.id)) return;
  if (ev.difficulty && !ev.difficulty.includes(state.config.difficulty)) return;
  state.firedEvents.push(ev.id);
  push(ctx, { t: ctx.t, kind: 'event', event: ev.id, channel: ev.channel, from: ev.from, title: ev.title, body: ev.body, imageCaption: ev.imageCaption });
  if (ev.callFrom && !state.pendingCalls.includes(ev.callFrom) && state.activeCharacter !== ev.callFrom) {
    state.pendingCalls.push(ev.callFrom);
  }
  if (ev.effects) applyEffects(ev.effects, ctx);
}

function runRules(ctx: StepCtx) {
  const { scenario, state } = ctx;
  for (const rule of scenario.rules) {
    const cond = rule.when;
    // Las reglas disparadas por intención solo aplican si se habla con el personaje que responde.
    const hasIntent = cond.intent !== undefined;
    const hasAction = cond.action !== undefined;
    if (hasIntent && ctx.intents.length === 0) continue;
    if (hasAction && !ctx.action) continue;
    if (hasIntent && cond.character === undefined) {
      const who = ruleCharacter(rule, scenario);
      if (who && who !== state.activeCharacter && state.config.modality !== 'reunion') continue;
    }
    if (!matchCondition(cond, ctx)) continue;
    const fired = state.firedRules.includes(rule.id);
    if (fired && !rule.repeatable) {
      if (rule.repeatLine && hasIntent) replyFor(ctx, rule.repeatLine.character).lines.push(rule.repeatLine.text);
      continue;
    }
    if (!fired) state.firedRules.push(rule.id);
    applyEffects(rule.effects, ctx);
  }
}

function postStep(ctx: StepCtx) {
  const { scenario, state, t } = ctx;
  const factor = TIME_FACTOR[state.config.difficulty];
  for (const ev of scenario.events) {
    if (state.firedEvents.includes(ev.id)) continue;
    if (ev.difficulty && !ev.difficulty.includes(state.config.difficulty)) continue;
    const timeOk = ev.at !== undefined && t >= ev.at * factor;
    const condOk = ev.when !== undefined && matchCondition(ev.when, { ...ctx, intents: [], action: undefined });
    if ((ev.at !== undefined && ev.when !== undefined && timeOk && condOk) || (ev.when === undefined && timeOk) || (ev.at === undefined && condOk)) {
      fireEvent(ev, ctx);
    }
  }
  // Reglas de estado (sin intención ni acción): se evalúan en cada paso.
  for (const rule of scenario.rules) {
    if (rule.when.intent !== undefined || rule.when.action !== undefined) continue;
    if (state.firedRules.includes(rule.id) && !rule.repeatable) continue;
    if (!matchCondition(rule.when, { ...ctx, intents: [], action: undefined })) continue;
    if (!state.firedRules.includes(rule.id)) state.firedRules.push(rule.id);
    applyEffects(rule.effects, ctx);
  }
  if (state.risk >= scenario.escalation.threshold && !state.flags.includes('__escalada')) {
    state.flags.push('__escalada');
    push(ctx, { t, kind: 'system', text: `ESCALAMIENTO: ${scenario.escalation.description}`, severity: 'critico' });
    if (scenario.escalation.event) {
      const ev = scenario.events.find((e) => e.id === scenario.escalation.event);
      if (ev) fireEvent(ev, ctx);
    }
  }
  if (t >= state.config.durationMin * 60 && !state.flags.includes('__fin')) {
    state.flags.push('__fin');
    state.endReason = 'Tiempo de simulación agotado';
  }
}

function finish(ctx: StepCtx): StepResult {
  return { state: ctx.state, replies: [...ctx.replies.values()].filter((r) => r.lines.length || r.newFacts.length), newEntries: ctx.entries };
}

function newCtx(state: SessionState, scenario: Scenario, nowMs: number, intents: string[] = [], action?: string): StepCtx {
  const s = clone(state);
  s.elapsed = elapsedAt(state, nowMs);
  return { scenario, state: s, t: s.elapsed, intents, action, replies: new Map(), entries: [] };
}

// ───────────────────────── API pública ─────────────────────────

export function answerCall(state: SessionState, scenario: Scenario, characterId: string, nowMs: number): StepResult {
  const ctx = newCtx(state, scenario, nowMs);
  if (ctx.state.status !== 'activa') return finish(ctx);
  const ch = scenario.characters.find((c) => c.id === characterId);
  if (!ch) return finish(ctx);
  ctx.state.pendingCalls = ctx.state.pendingCalls.filter((c) => c !== characterId);
  const prev = ctx.state.activeCharacter;
  ctx.state.activeCharacter = characterId;
  const flag = `contesto_${characterId}`;
  if (!ctx.state.flags.includes(flag)) {
    ctx.state.flags.push(flag);
    ctx.state.actionsDone[flag] = ctx.t;
    replyFor(ctx, characterId).lines.push(ch.opening);
  }
  push(ctx, { t: ctx.t, kind: 'system', text: prev ? `Cambio de línea: ahora con ${ch.name} (${prev ? charName(scenario, prev) + ' en espera' : ''}).` : `Llamada contestada: ${ch.name}.`, severity: 'info' });
  postStep(ctx);
  return finish(ctx);
}

export function switchTo(state: SessionState, scenario: Scenario, characterId: string, nowMs: number): StepResult {
  const ctx = newCtx(state, scenario, nowMs);
  if (ctx.state.status !== 'activa') return finish(ctx);
  ctx.state.activeCharacter = characterId;
  push(ctx, { t: ctx.t, kind: 'system', text: `Interlocutor activo: ${charName(scenario, characterId)}.`, severity: 'info' });
  return finish(ctx);
}

/** El participante cuelga la línea activa. El personaje queda disponible para retomar si no se perdió comunicación. */
export function hangUp(state: SessionState, scenario: Scenario, nowMs: number): StepResult {
  const ctx = newCtx(state, scenario, nowMs);
  const who = ctx.state.activeCharacter;
  if (ctx.state.status !== 'activa' || !who) return finish(ctx);
  ctx.state.activeCharacter = '';
  if (!ctx.state.flags.includes(`colgo_${who}`)) ctx.state.flags.push(`colgo_${who}`);
  push(ctx, { t: ctx.t, kind: 'system', text: `El participante colgó la llamada con ${charName(scenario, who)}.`, severity: 'info' });
  postStep(ctx);
  return finish(ctx);
}

export function processUtterance(
  state: SessionState,
  scenario: Scenario,
  text: string,
  intents: string[],
  nowMs: number,
): StepResult {
  const ctx = newCtx(state, scenario, nowMs, intents);
  const s = ctx.state;
  if (s.status !== 'activa' || !s.activeCharacter) return finish(ctx);
  const to = s.activeCharacter;
  push(ctx, { t: ctx.t, kind: 'participant', to, text, intents });

  if (s.disconnected.includes(to)) {
    push(ctx, { t: ctx.t, kind: 'system', text: `Sin comunicación con ${charName(scenario, to)}. La línea no responde.`, severity: 'riesgo' });
    postStep(ctx);
    return finish(ctx);
  }

  const defs = getIntents(scenario);
  for (const id of intents) {
    if (s.intentsSeen[id] === undefined) s.intentsSeen[id] = ctx.t;
    const def = defs.find((d) => d.id === id);
    if (def?.improper) {
      s.improperIntents.push({ intent: id, t: ctx.t, text });
      s.risk = Math.min(100, s.risk + 4);
      push(ctx, { t: ctx.t, kind: 'system', text: `Conducta observada: ${def.label}.`, severity: 'riesgo' });
    }
  }

  // Contención emocional genérica: baja un nivel la angustia del interlocutor.
  if (intents.includes('calmar')) {
    const cur = s.emotions[to];
    const next: Partial<Record<Emotion, Emotion>> = { panico: 'angustia', angustia: 'nervioso', hostil: 'molesto' };
    if (next[cur]) {
      s.emotions[to] = next[cur]!;
      replyFor(ctx, to).emotion = s.emotions[to];
    }
    if (!s.flags.includes(`calmado_${to}`)) s.flags.push(`calmado_${to}`);
  }

  runRules(ctx);
  postStep(ctx);

  const r = ctx.replies.get(to);
  if (!r || r.lines.length === 0) {
    const ch = scenario.characters.find((c) => c.id === to)!;
    const idx = s.fallbackIdx[to] ?? 0;
    s.fallbackIdx[to] = idx + 1;
    const rr = replyFor(ctx, to);
    rr.lines.push(ch.fallbacks[idx % ch.fallbacks.length]);
    rr.isFallback = true;
    if (intents.length === 0) s.unanswered += 1;
  }
  return finish(ctx);
}

export function performAction(state: SessionState, scenario: Scenario, actionId: string, note: string | undefined, nowMs: number): StepResult {
  const ctx = newCtx(state, scenario, nowMs, [], actionId);
  const s = ctx.state;
  if (s.status !== 'activa') return finish(ctx);
  const def = getActions(scenario).find((a) => a.id === actionId);
  if (!def) return finish(ctx);
  if (s.actionsDone[actionId] === undefined) s.actionsDone[actionId] = ctx.t;
  push(ctx, { t: ctx.t, kind: 'action', action: actionId, label: def.label, note: note?.trim() || undefined, factsKnown: Object.keys(s.revealed) });
  push(ctx, { t: ctx.t, kind: 'event', event: `ack_${actionId}`, channel: 'sistema', from: 'Sistema', title: def.label, body: def.ack });
  runRules(ctx);
  postStep(ctx);
  return finish(ctx);
}

export function addLogEntry(state: SessionState, scenario: Scenario, text: string, nowMs: number): StepResult {
  const ctx = newCtx(state, scenario, nowMs);
  if (ctx.state.status !== 'activa' || !text.trim()) return finish(ctx);
  push(ctx, { t: ctx.t, kind: 'log', text: text.trim().slice(0, 2000) });
  postStep(ctx);
  return finish(ctx);
}

export function tick(state: SessionState, scenario: Scenario, nowMs: number): StepResult {
  const ctx = newCtx(state, scenario, nowMs);
  if (ctx.state.status !== 'activa') return finish(ctx);
  postStep(ctx);
  return finish(ctx);
}

/** Registra la línea final (canónica o generada por IA) de un personaje. */
export function appendCharacterLine(state: SessionState, character: string, text: string, guidance: string[], t?: number): SessionState {
  const s = clone(state);
  s.timeline.push({ t: t ?? s.elapsed, kind: 'character', from: character, text, guidance });
  return s;
}

export function shouldEnd(state: SessionState): boolean {
  return state.status === 'activa' && state.flags.includes('__fin');
}

export function endSession(state: SessionState, scenario: Scenario, nowMs: number, closureSummary: string, reason?: string): SessionState {
  const s = clone(state);
  if (s.status === 'finalizada') return s;
  s.elapsed = elapsedAt(state, nowMs);
  s.status = 'finalizada';
  s.closureSummary = closureSummary.trim().slice(0, 4000);
  s.endReason = s.endReason ?? reason ?? 'Cierre del incidente por el participante';
  const factor = TIME_FACTOR[s.config.difficulty];
  if (!s.outcome) {
    const match = scenario.outcomes.find((o) => !o.when || evalCheck(o.when, s, factor));
    s.outcome = (match ?? scenario.outcomes[scenario.outcomes.length - 1]).id;
  }
  s.timeline.push({ t: s.elapsed, kind: 'system', text: `Fin de simulación — ${s.endReason}.`, severity: 'info' });
  return s;
}

// ───────────────────────── Verificaciones finales ─────────────────────────

export function evalCheck(check: Check, s: SessionState, factor: number): boolean {
  if (check.fact !== undefined) {
    const t = s.revealed[check.fact];
    if (t === undefined) return false;
    if (check.factWithin !== undefined && t > check.factWithin * factor) return false;
  }
  if (check.action !== undefined) {
    const entries = s.timeline.filter((e): e is Extract<TimelineEntry, { kind: 'action' }> => e.kind === 'action' && e.action === check.action);
    const ok = entries.some((e) => {
      if (check.within !== undefined && e.t > check.within * factor) return false;
      if (check.afterFact !== undefined && !asArray(check.afterFact).every((f) => e.factsKnown.includes(f))) return false;
      return true;
    });
    if (!ok) return false;
  }
  if (check.intent !== undefined) {
    const t = s.intentsSeen[check.intent];
    if (t === undefined) return false;
    if (check.intentWithin !== undefined && t > check.intentWithin * factor) return false;
  }
  if (check.flag !== undefined && !s.flags.includes(check.flag)) return false;
  const logs = s.timeline.filter((e) => e.kind === 'log');
  if (check.minLogEntries !== undefined && logs.length < check.minLogEntries) return false;
  if (check.firstLogWithin !== undefined && (logs.length === 0 || logs[0].t > check.firstLogWithin * factor)) return false;
  if (check.closure && (s.closureSummary ?? '').trim().length < 40) return false;
  if (check.outcome !== undefined && s.outcome !== check.outcome) return false;
  if (check.not && evalCheck(check.not, s, factor)) return false;
  if (check.all && !check.all.every((c) => evalCheck(c, s, factor))) return false;
  if (check.any && !check.any.some((c) => evalCheck(c, s, factor))) return false;
  return true;
}
