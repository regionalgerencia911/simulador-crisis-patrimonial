import { evalCheck, getIntents, TIME_FACTOR } from './engine';
import {
  COMPETENCY_LABELS,
  type Competency,
  type EvaluationResult,
  type EvaluationSettings,
  type Scenario,
  type SessionState,
} from './types';

export const DEFAULT_SETTINGS: EvaluationSettings = {
  weights: { comunicacion: 20, evaluacion: 15, decisiones: 25, protocolos: 20, coordinacion: 10, registro: 10 },
  passingScore: 80,
};

/** Penalización por conducta indebida (promesas, minimizar, culpar, etc.). */
export const IMPROPER_PENALTY = 3;
export const IMPROPER_PENALTY_MAX = 12;

const COMPETENCIES = Object.keys(COMPETENCY_LABELS) as Competency[];

/**
 * Evaluación determinista: mismo historial ⇒ misma calificación.
 * El significado de lo dicho ya fue interpretado al clasificar intenciones
 * (IA semántica o heurística), por lo que aquí no se comparan palabras.
 */
export function evaluate(state: SessionState, scenario: Scenario, settings: EvaluationSettings = DEFAULT_SETTINGS): EvaluationResult {
  const factor = TIME_FACTOR[state.config.difficulty];
  const criteria = scenario.criteria.map((c) => ({
    id: c.id,
    label: c.label,
    competency: c.competency,
    points: c.points,
    earned: evalCheck(c.check, state, factor),
    recommendation: c.recommendation,
  }));

  const byCompetency = {} as EvaluationResult['byCompetency'];
  let weightSum = 0;
  let weighted = 0;
  for (const comp of COMPETENCIES) {
    const list = criteria.filter((c) => c.competency === comp);
    const possible = list.reduce((a, c) => a + c.points, 0);
    const earned = list.filter((c) => c.earned).reduce((a, c) => a + c.points, 0);
    const weight = settings.weights[comp] ?? 0;
    const w = possible > 0 ? (earned / possible) * weight : 0;
    byCompetency[comp] = { earned, possible, weighted: Math.round(w * 10) / 10, weight };
    if (possible > 0) {
      weightSum += weight;
      weighted += w;
    }
  }
  let score = weightSum > 0 ? (weighted / weightSum) * 100 : 0;

  const intentDefs = getIntents(scenario);
  const improperConduct = state.improperIntents.map((i) => ({
    ...i,
    label: intentDefs.find((d) => d.id === i.intent)?.label ?? i.intent,
  }));
  const penalty = Math.min(IMPROPER_PENALTY_MAX, improperConduct.length * IMPROPER_PENALTY);
  score = Math.max(0, Math.round(score - penalty));

  const criticalErrors = scenario.criticalErrors
    .filter((ce) => evalCheck(ce.check, state, factor))
    .map((ce) => ({ id: ce.id, label: ce.label, justification: ce.justification }));

  const passed = score >= settings.passingScore && criticalErrors.length === 0;

  const infoObtained = scenario.facts
    .filter((f) => state.revealed[f.id] !== undefined)
    .map((f) => ({ id: f.id, label: f.label, t: state.revealed[f.id] }))
    .sort((a, b) => a.t - b.t);
  const infoMissed = scenario.facts
    .filter((f) => state.revealed[f.id] === undefined)
    .map((f) => ({ id: f.id, label: f.label, critical: !!f.critical }))
    .sort((a, b) => Number(b.critical) - Number(a.critical));

  const decisionComps: Competency[] = ['decisiones', 'protocolos', 'coordinacion'];
  const strengths = COMPETENCIES.filter((c) => byCompetency[c].possible > 0 && byCompetency[c].earned / byCompetency[c].possible >= 0.8).map(
    (c) => `${COMPETENCY_LABELS[c]}: desempeño sólido (${byCompetency[c].earned}/${byCompetency[c].possible} pts).`,
  );
  const goodDecisions = criteria.filter((c) => c.earned && decisionComps.includes(c.competency)).map((c) => c.label);
  const badDecisions = [
    ...criteria.filter((c) => !c.earned && decisionComps.includes(c.competency)).map((c) => `No cumplido: ${c.label}`),
    ...criticalErrors.map((c) => `Error crítico: ${c.label}`),
  ];
  const errors = [
    ...criteria.filter((c) => !c.earned).map((c) => c.label),
    ...improperConduct.map((i) => `Conducta indebida: ${i.label}`),
  ];

  const recommendations = Array.from(
    new Set([
      ...criteria.filter((c) => !c.earned && c.recommendation).map((c) => c.recommendation!),
      ...(passed ? [] : scenario.trainingRecommendations),
    ]),
  );

  const weak = COMPETENCIES.filter((c) => byCompetency[c].possible > 0 && byCompetency[c].earned / byCompetency[c].possible < 0.6).map(
    (c) => COMPETENCY_LABELS[c],
  );
  const reinforcement = passed
    ? undefined
    : `Reforzamiento obligatorio: repetir "${scenario.name}" en un plazo máximo de 15 días${
        criticalErrors.length ? ' tras una sesión de retroalimentación sobre los errores críticos' : ''
      }. Competencias a reforzar: ${weak.length ? weak.join(', ') : 'las señaladas en errores detectados'}.`;

  const outcome = scenario.outcomes.find((o) => o.id === state.outcome) ?? scenario.outcomes[scenario.outcomes.length - 1];

  return {
    score,
    passed,
    passingScore: settings.passingScore,
    byCompetency,
    criteria,
    criticalErrors,
    improperConduct,
    infoObtained,
    infoMissed,
    strengths,
    errors,
    goodDecisions,
    badDecisions,
    recommendations,
    reinforcement,
    outcome,
    durationSec: state.elapsed,
  };
}
