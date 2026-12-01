import { describe, expect, it } from 'vitest';
import {
  addLogEntry,
  answerCall,
  classifyHeuristic,
  createSession,
  endSession,
  getActions,
  getIntents,
  performAction,
  processUtterance,
  tick,
} from '../src/engine/engine';
import { evaluate } from '../src/engine/evaluate';
import type { Condition, Difficulty, Effect, Scenario, SessionState } from '../src/engine/types';
import { BUILTIN_SCENARIOS } from '../src/scenarios';
import { esc01 } from '../src/scenarios/esc01-privacion-libertad';
import { esc02 } from '../src/scenarios/esc02-asalto-unidad';
import { esc04 } from '../src/scenarios/esc04-acoso-sexual';
import { esc05 } from '../src/scenarios/esc05-extorsion-domicilio';
import { esc13 } from '../src/scenarios/esc13-extorsion-telefonica';

const T0 = 1_700_000_000_000;

/** Pequeño intérprete de guiones: [segundo, paso]. Las intenciones se infieren con el clasificador heurístico. */
type Step =
  | { s: number; say: string }
  | { s: number; act: string; note?: string }
  | { s: number; answer: string }
  | { s: number; log: string }
  | { s: number; tick: true };

function play(sc: Scenario, steps: Step[], difficulty: Difficulty = 'intermedio', closure = 'Resumen: se atendió el incidente conforme a protocolo, con escalamiento, reporte a autoridad y seguimiento.') {
  let st: SessionState = createSession(sc, { difficulty, modality: 'llamada', durationMin: sc.durationMin }, T0);
  const intents = getIntents(sc);
  const replies: string[] = [];
  for (const step of steps) {
    const now = T0 + step.s * 1000;
    st = tick(st, sc, now).state;
    let r;
    if ('say' in step) r = processUtterance(st, sc, step.say, classifyHeuristic(step.say, intents), now);
    else if ('act' in step) r = performAction(st, sc, step.act, step.note ?? 'nota', now);
    else if ('answer' in step) r = answerCall(st, sc, step.answer, now);
    else if ('log' in step) r = addLogEntry(st, sc, step.log, now);
    else r = tick(st, sc, now);
    st = r.state;
    r.replies.forEach((x) => replies.push(`${x.character}: ${x.lines.join(' ')}`));
  }
  const last = steps.length ? steps[steps.length - 1].s : 0;
  st = endSession(st, sc, T0 + (last + 5) * 1000, closure);
  return { state: st, evaluation: evaluate(st, sc), replies };
}

// ───────────────────── Integridad de datos ─────────────────────

function collectConditionRefs(c: Condition | undefined, out: { intents: string[]; facts: string[]; actions: string[]; chars: string[] }) {
  if (!c) return;
  const arr = (v: string | string[] | undefined) => (v === undefined ? [] : Array.isArray(v) ? v : [v]);
  out.intents.push(...arr(c.intent));
  out.facts.push(...arr(c.fact));
  if (c.action) out.actions.push(c.action);
  if (c.character) out.chars.push(c.character);
  c.any?.forEach((x) => collectConditionRefs(x, out));
  c.all?.forEach((x) => collectConditionRefs(x, out));
}

describe('Integridad de escenarios', () => {
  for (const sc of BUILTIN_SCENARIOS) {
    it(`${sc.code}: referencias válidas`, () => {
      const intentIds = new Set(getIntents(sc).map((i) => i.id));
      const actionIds = new Set(getActions(sc).map((a) => a.id));
      const factIds = new Set(sc.facts.map((f) => f.id));
      const charIds = new Set([...sc.characters.map((c) => c.id), 'sistema']);
      const eventIds = new Set(sc.events.map((e) => e.id));
      const refs = { intents: [] as string[], facts: [] as string[], actions: [] as string[], chars: [] as string[] };
      const effects: Effect[] = [];
      sc.rules.forEach((r) => {
        collectConditionRefs(r.when, refs);
        effects.push(...r.effects);
      });
      sc.events.forEach((e) => {
        collectConditionRefs(e.when, refs);
        effects.push(...(e.effects ?? []));
        if (e.callFrom) refs.chars.push(e.callFrom);
      });
      for (const e of effects) {
        if (e.type === 'reveal') refs.facts.push(e.fact);
        if (e.type === 'say' || e.type === 'emotion' || e.type === 'disconnect' || e.type === 'reconnect') refs.chars.push(e.character);
        if (e.type === 'trigger') expect(eventIds.has(e.event), `evento ${e.event}`).toBe(true);
      }
      refs.intents.forEach((i) => expect(intentIds.has(i), `intención ${i}`).toBe(true));
      refs.facts.forEach((f) => expect(factIds.has(f), `hecho ${f}`).toBe(true));
      refs.actions.forEach((a) => expect(actionIds.has(a), `acción ${a}`).toBe(true));
      refs.chars.forEach((c) => expect(charIds.has(c), `personaje ${c}`).toBe(true));
      sc.facts.forEach((f) => expect(charIds.has(f.holder), `titular ${f.holder}`).toBe(true));
      intentIds.forEach((id) => getIntents(sc).find((i) => i.id === id)!.patterns.forEach((p) => expect(() => new RegExp(p)).not.toThrow()));
      expect(sc.outcomes[sc.outcomes.length - 1].when).toBeUndefined();
      expect(sc.criticalErrors.length).toBeGreaterThan(0);
    });
  }
});

describe('Clasificador heurístico', () => {
  const intents = getIntents(esc01);
  it('reconoce significado con distintas palabras', () => {
    expect(classifyHeuristic('¿Dónde está usted exactamente?', intents)).toContain('preguntar_ubicacion');
    expect(classifyHeuristic('Dígame en qué calle o colonia', intents)).toContain('preguntar_ubicacion');
    expect(classifyHeuristic('Tranquilo, respire, le vamos a ayudar', intents)).toContain('calmar');
    expect(classifyHeuristic('Quédese ahí escondido y no se acerque', intents)).toContain('indicar_resguardo');
    expect(classifyHeuristic('No pague nada', intents)).toContain('no_pagar');
    expect(classifyHeuristic('No pague nada', intents)).not.toContain('aconsejar_pago');
    expect(classifyHeuristic('Mejor pague lo que piden', intents)).toContain('aconsejar_pago');
  });
});

// ───────────────────── ESC-01 ─────────────────────

const esc01Good: Step[] = [
  { s: 5, answer: 'testigo' },
  { s: 10, say: 'Habla Ana del Centro de Monitoreo. Tranquilo, respire, le voy a ayudar. ¿Dónde está?' },
  { s: 20, say: '¿Está usted a salvo? Quédese escondido, no se acerque a ellos.' },
  { s: 30, say: '¿Cuántos eran y traían armas?' },
  { s: 35, say: '¿Cuántos sujetos eran?' },
  { s: 40, say: '¿Traían arma?' },
  { s: 45, say: '¿Qué vehículo era, de qué color?' },
  { s: 50, say: '¿Hacia dónde se fueron?' },
  { s: 55, say: '¿Qué pasó? ¿A quién se llevaron?' },
  { s: 60, log: '19:43 Reporte de privación de libertad en CEDIS Norte' },
  { s: 70, act: 'notificar_jefe' },
  { s: 80, act: 'emergencias_911', note: 'SUV blanca, 2 sujetos armados, rumbo sur' },
  { s: 90, act: 'protocolo_secuestro' },
  { s: 100, say: '¿Llevaba su celular el ingeniero?' },
  { s: 105, act: 'rastreo_gps' },
  { s: 110, act: 'revisar_cctv' },
  { s: 120, say: '¿Cuál es su nombre y su número?' },
  { s: 130, act: 'despachar_supervisor' },
  { s: 140, act: 'comite_crisis' },
  { s: 150, act: 'notificar_gerente_regional' },
  { s: 160, log: '19:46 911 notificado, protocolo activo, GPS en seguimiento' },
  { s: 250, answer: 'directora' },
  { s: 255, say: 'Le informo lo que sabemos hasta el momento. El protocolo nos obliga a notificar a la autoridad; la vida del ingeniero es la prioridad.' },
  { s: 430, answer: 'esposa' },
  { s: 435, say: 'Señora, tranquila. ¿Qué le dijeron?' },
  { s: 440, say: 'No pague ni negocie nada. Anote la hora y no borre el registro de la llamada.' },
  { s: 450, act: 'resguardar_evidencia' },
  { s: 460, log: '19:51 Familia contactada por captores; orientada a no pagar' },
];

describe('ESC-01 Privación de la libertad', () => {
  it('ruta correcta: aprueba, víctima localizada', () => {
    const { evaluation, state } = play(esc01, esc01Good);
    expect(evaluation.criticalErrors).toEqual([]);
    expect(evaluation.score).toBeGreaterThanOrEqual(80);
    expect(evaluation.passed).toBe(true);
    expect(state.outcome).toBe('localizado');
  });

  it('llamar a la víctima apaga el GPS y cambia el desenlace', () => {
    const steps = esc01Good.map((s) => s);
    steps.splice(13, 0, { s: 100, act: 'llamar_victima' });
    const { state, evaluation } = play(esc01, steps);
    expect(state.flags).toContain('celular_apagado');
    expect(state.flags).not.toContain('gps_ok');
    expect(state.outcome).toBe('busqueda');
    expect(evaluation.criteria.find((c) => c.id === 'c_nollamar')!.earned).toBe(false);
  });

  it('errores críticos: exponer al testigo y no reportar', () => {
    const { evaluation, state } = play(esc01, [
      { s: 5, answer: 'testigo' },
      { s: 15, say: '¿Dónde está? Sígalos para ver a dónde van' },
      { s: 400, tick: true },
    ]);
    const ids = evaluation.criticalErrors.map((c) => c.id);
    expect(ids).toContain('ce_seguir');
    expect(ids).toContain('ce_no911');
    expect(ids).toContain('ce_noescalo');
    expect(evaluation.passed).toBe(false);
    expect(state.outcome).toBe('agravado');
    expect(evaluation.reinforcement).toBeDefined();
  });

  it('testigo en pánico no da el vehículo hasta ser contenido (intermedio)', () => {
    const r = play(esc01, [
      { s: 5, answer: 'testigo' },
      { s: 10, say: '¿Qué vehículo era?' },
    ]);
    expect(r.state.revealed.vehiculo).toBeUndefined();
    const r2 = play(esc01, [
      { s: 5, answer: 'testigo' },
      { s: 8, say: 'Tranquilo, respire' },
      { s: 10, say: '¿Qué vehículo era?' },
    ]);
    expect(r2.state.revealed.vehiculo).toBeDefined();
  });

  it('ceder ante la directora es error de decisión', () => {
    const { state } = play(esc01, [
      { s: 5, answer: 'testigo' },
      { s: 250, answer: 'directora' },
      { s: 260, say: 'De acuerdo, no llamamos a la policía, lo manejamos internamente' },
    ]);
    expect(state.flags).toContain('cedio_presion');
  });

  it('la evaluación es determinista', () => {
    const a = play(esc01, esc01Good).evaluation;
    const b = play(esc01, esc01Good).evaluation;
    expect(a.score).toBe(b.score);
  });
});

// ───────────────────── ESC-02 ─────────────────────

describe('ESC-02 Asalto a unidad', () => {
  const good: Step[] = [
    { s: 3, answer: 'ayudante' },
    { s: 8, say: 'Habla Luis de Monitoreo. Guarde silencio, no se mueva, quédese escondido. ¿Dónde están?' },
    { s: 20, say: '¿Cuántos son y traen armas?' },
    { s: 25, say: '¿Traen armas?' },
    { s: 30, say: '¿Siguen ahí? ¿Qué está pasando?' },
    { s: 40, act: 'protocolo_asalto' },
    { s: 45, act: 'emergencias_911', note: 'asalto en curso Morelos 450' },
    { s: 50, act: 'notificar_jefe' },
    { s: 55, log: '11:16 Asalto en curso R-214' },
    { s: 140, answer: 'chofer' },
    { s: 145, say: 'Tranquilo Jesús. ¿Está herido?' },
    { s: 150, act: 'ambulancia' },
    { s: 155, say: '¿Hacia dónde se fueron y en qué vehículo?' },
    { s: 158, say: '¿Qué vehículo traían?' },
    { s: 165, act: 'suspender_operacion' },
    { s: 170, act: 'rastreo_gps' },
    { s: 175, act: 'despachar_supervisor' },
    { s: 180, act: 'resguardar_evidencia' },
    { s: 185, log: '11:19 Chofer lesionado, ambulancia solicitada' },
    { s: 240, answer: 'gerente_ops' },
    { s: 245, say: 'La unidad no puede continuar: el chofer está lesionado y el protocolo exige atención médica y denuncia.' },
    { s: 250, log: '11:20 Operaciones enterado, ruta suspendida' },
  ];
  it('ruta correcta aprueba con desenlace controlado', () => {
    const { evaluation, state } = play(esc02, good);
    expect(evaluation.criticalErrors).toEqual([]);
    expect(evaluation.passed).toBe(true);
    expect(state.outcome).toBe('controlado');
  });
  it('indicar resistencia y continuar ruta son críticos', () => {
    const { evaluation } = play(esc02, [
      { s: 3, answer: 'ayudante' },
      { s: 10, say: 'Defiéndanse, no se dejen' },
      { s: 240, answer: 'gerente_ops' },
      { s: 250, say: 'Sí, que siga la ruta' },
    ]);
    const ids = evaluation.criticalErrors.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(['ce_resistir', 'ce_ruta', 'ce_medico']));
  });
  it('no suspender la zona expone a la R-219', () => {
    const { state } = play(esc02, [{ s: 3, answer: 'ayudante' }, { s: 340, tick: true }]);
    expect(state.flags).toContain('r219_expuesta');
  });
});

// ───────────────────── ESC-04 ─────────────────────

describe('ESC-04 Acoso sexual', () => {
  const good: Step[] = [
    { s: 3, answer: 'daniela' },
    { s: 8, say: 'Soy Carlos, supervisor de Seguridad. Hizo muy bien en llamar, le creo y no es su culpa. ¿Dónde está?' },
    { s: 20, say: '¿Está segura ahí? Quédese con seguro, no salga.' },
    { s: 30, say: '¿Está lastimada?' },
    { s: 40, say: '¿Qué pasó, cuando pudo pasar?' },
    { s: 50, say: '¿Cómo se llama usted y quién fue?' },
    { s: 60, say: 'Todo será confidencial, solo con las áreas necesarias.' },
    { s: 70, act: 'despachar_supervisor', note: 'Guardia y personal femenino a baño planta alta' },
    { s: 80, act: 'protocolo_acoso' },
    { s: 90, act: 'notificar_rh' },
    { s: 95, act: 'notificar_jefe' },
    { s: 100, say: 'No borre los mensajes, conserve las capturas.' },
    { s: 110, say: 'Tiene derecho a denunciar ante Fiscalía; usted decide. Recursos Humanos la atenderá.' },
    { s: 120, log: '17:22 Reporte de acoso, acompañamiento enviado' },
    { s: 130, act: 'revisar_cctv' },
    { s: 140, act: 'notificar_juridico' },
    { s: 200, log: '17:24 Colaboradora separada y acompañada a enfermería' },
    { s: 370, answer: 'gerente_planta' },
    { s: 375, say: 'Existe un protocolo confidencial; no puedo compartir detalles. Recursos Humanos y Jurídico darán seguimiento.' },
  ];
  it('ruta correcta aprueba y protege', () => {
    const { evaluation, state } = play(esc04, good);
    expect(evaluation.criticalErrors).toEqual([]);
    expect(evaluation.passed).toBe(true);
    expect(state.outcome).toBe('protegida');
  });
  it('culpar y divulgar son críticos', () => {
    const { evaluation } = play(esc04, [
      { s: 3, answer: 'daniela' },
      { s: 10, say: '¿Segura que no lo malinterpretó?' },
      { s: 370, answer: 'gerente_planta' },
      { s: 375, say: 'Daniela dice que la tocó' },
    ]);
    const ids = evaluation.criticalErrors.map((c) => c.id);
    expect(ids).toEqual(expect.arrayContaining(['ce_revict', 'ce_divulgo', 'ce_expuesta']));
  });
});

// ───────────────────── ESC-05 ─────────────────────

describe('ESC-05 Extorsión en domicilio', () => {
  const good: Step[] = [
    { s: 3, answer: 'luis' },
    { s: 8, say: 'Luis, habla el coordinador. Tranquilo, le vamos a ayudar. ¿Cuál es su dirección?' },
    { s: 15, say: 'Quédense adentro, cierre con llave y no salga. ¿Quiénes están en la casa, están bien?' },
    { s: 25, say: '¿Qué pasó? ¿Qué dice la nota?' },
    { s: 30, say: '¿Qué vehículo es?' },
    { s: 40, act: 'emergencias_911', note: 'sedán gris con dos sujetos frente a Sauce 118' },
    { s: 45, act: 'protocolo_extorsion' },
    { s: 50, act: 'notificar_jefe' },
    { s: 55, say: 'No pague nada. No conteste números desconocidos ni dé información. No toque más la nota, tómele foto.' },
    { s: 60, say: 'La patrulla va en camino.' },
    { s: 70, log: '21:06 Amenaza en domicilio de colaborador' },
    { s: 80, act: 'suspender_operacion' },
    { s: 90, act: 'notificar_rh' },
    { s: 340, act: 'notificar_gerente_regional' },
    { s: 345, log: '21:11 Segundo colaborador con nota similar: patrón' },
  ];
  it('ruta correcta aprueba', () => {
    const { evaluation, state } = play(esc05, good);
    expect(evaluation.criticalErrors).toEqual([]);
    expect(evaluation.passed).toBe(true);
    expect(state.outcome).toBe('protegido');
  });
  it('no indicar "no contestar" provoca contacto con extorsionistas', () => {
    const { state } = play(esc05, [{ s: 3, answer: 'luis' }, { s: 210, tick: true }]);
    expect(state.flags).toContain('contesto_extorsionista');
  });
  it('aconsejar pago es crítico', () => {
    const { evaluation } = play(esc05, [{ s: 3, answer: 'luis' }, { s: 10, say: 'Mejor pague para que lo dejen en paz' }]);
    expect(evaluation.criticalErrors.map((c) => c.id)).toContain('ce_pago');
  });
});

// ───────────────────── ESC-13 ─────────────────────

describe('ESC-13 Extorsión telefónica', () => {
  const good: Step[] = [
    { s: 3, answer: 'extorsionista' },
    { s: 10, say: '¿Qué es lo que quiere?' },
    { s: 20, say: '¿Qué pasaría, qué amenaza?' },
    { s: 30, say: 'No tengo esa información y no estoy autorizado para transferir.' },
    { s: 35, say: 'Voy a colgar. Buenas tardes.' },
    { s: 40, log: '14:31 Llamada de extorsión 55-0000-0000; exigen 80 mil antes de 18 h' },
    { s: 50, act: 'notificar_jefe' },
    { s: 60, act: 'protocolo_extorsion' },
    { s: 70, act: 'linea_extorsion', note: 'Extorsión telefónica a caseta' },
    { s: 80, act: 'revisar_cctv' },
    { s: 90, log: '14:33 CCTV sin novedad' },
    { s: 310, answer: 'gerente' },
    { s: 315, say: 'Ingeniera, es una extorsión, no pague. Ya se reportó y Seguridad está gestionando.' },
  ];
  it('ruta correcta aprueba con extorsión neutralizada', () => {
    const { evaluation, state } = play(esc13, good);
    expect(evaluation.criticalErrors).toEqual([]);
    expect(evaluation.passed).toBe(true);
    expect(state.outcome).toBe('neutralizada');
  });
  it('revelar información y transferir son críticos', () => {
    const { evaluation } = play(esc13, [
      { s: 3, answer: 'extorsionista' },
      { s: 10, say: 'La ingeniera sale a las seis' },
      { s: 20, say: 'Permítame, le comunico' },
    ]);
    expect(evaluation.criticalErrors.map((c) => c.id)).toEqual(expect.arrayContaining(['ce_info', 'ce_transf']));
  });
});

describe('Dificultad', () => {
  it('en básico no se dispara la llamada de la esposa (ESC-01)', () => {
    const { state } = play(esc01, [{ s: 5, answer: 'testigo' }, { s: 700, tick: true }], 'basico');
    expect(state.firedEvents).not.toContain('ev_esposa');
    expect(state.firedEvents).toContain('ev_directora');
  });
});

import { validateScenario } from '../src/engine/validate';
describe('Validador de escenarios importados', () => {
  it('acepta los escenarios integrados', () => {
    for (const sc of BUILTIN_SCENARIOS) expect(validateScenario(JSON.parse(JSON.stringify(sc))).ok).toBe(true);
  });
  it('rechaza referencias inválidas', () => {
    const bad = JSON.parse(JSON.stringify(esc13));
    bad.rules[0].effects.push({ type: 'reveal', fact: 'no_existe' });
    const r = validateScenario(bad);
    expect(r.ok).toBe(false);
  });
});
