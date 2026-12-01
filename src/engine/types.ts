/**
 * Tipos del Motor de Crisis.
 *
 * Principio de diseño: el MOTOR (reglas deterministas) controla los hechos,
 * el estado y la evolución del escenario. La IA solo (a) interpreta la
 * intención de lo que dice el participante y (b) da voz natural a los
 * personajes usando ÚNICAMENTE los hechos que el motor le autoriza.
 */

export type Competency =
  | 'comunicacion'
  | 'evaluacion'
  | 'decisiones'
  | 'protocolos'
  | 'coordinacion'
  | 'registro';

export const COMPETENCY_LABELS: Record<Competency, string> = {
  comunicacion: 'Comunicación',
  evaluacion: 'Evaluación inicial',
  decisiones: 'Toma de decisiones',
  protocolos: 'Activación de protocolos',
  coordinacion: 'Coordinación',
  registro: 'Registro y seguimiento',
};

export type Difficulty = 'basico' | 'intermedio' | 'avanzado';
export type Modality = 'llamada' | 'reunion' | 'multicanal';
export type RiskLevel = 'medio' | 'alto' | 'critico';
export type Emotion = 'panico' | 'angustia' | 'nervioso' | 'tranquilo' | 'hostil' | 'molesto';
export type Channel = 'llamada' | 'mensaje' | 'alerta' | 'reporte' | 'autoridad' | 'monitoreo' | 'foto' | 'sistema';
export type Position =
  | 'guardia'
  | 'operador_monitoreo'
  | 'supervisor'
  | 'coordinador'
  | 'jefe_seguridad'
  | 'gerente_regional';

export const POSITION_LABELS: Record<Position, string> = {
  guardia: 'Guardia de seguridad',
  operador_monitoreo: 'Operador de monitoreo',
  supervisor: 'Supervisor',
  coordinador: 'Coordinador',
  jefe_seguridad: 'Jefe de Seguridad',
  gerente_regional: 'Gerente Regional',
};

export interface VoiceProfile {
  gender: 'f' | 'm';
  rate?: number; // 0.5 - 2 (Web Speech)
  pitch?: number; // 0 - 2 (Web Speech)
  providerVoiceId?: string; // id de voz del proveedor TTS (p.ej. ElevenLabs)
}

export interface Character {
  id: string;
  name: string;
  role: string;
  /** Instrucciones de interpretación para la IA (personalidad, forma de hablar). */
  persona: string;
  initialEmotion: Emotion;
  voice: VoiceProfile;
  /** Frase con la que abre la comunicación (llamada entrante). */
  opening: string;
  /** Respuestas cuando el participante dice algo que el personaje no sabe o no entiende. */
  fallbacks: string[];
  /** Si se presenta como interlocutor de inicio. */
  initial?: boolean;
}

export interface Fact {
  id: string;
  /** Etiqueta corta para el reporte (p.ej. "Ubicación exacta"). */
  label: string;
  /** Verdad canónica del escenario. La IA no puede alterarla. */
  text: string;
  /** Información crítica: su omisión se reporta como "información no obtenida". */
  critical?: boolean;
  holder: string; // id de personaje
}

export interface IntentDef {
  id: string;
  label: string;
  /** Descripción semántica usada por el clasificador de IA. */
  description: string;
  /** Patrones (regex sobre texto normalizado sin acentos) para el clasificador heurístico. */
  patterns: string[];
  /** Intención indebida: se registra como error de conducción. */
  improper?: boolean;
}

export interface ActionDef {
  id: string;
  label: string;
  category: 'escalamiento' | 'protocolo' | 'coordinacion' | 'recursos' | 'comunicacion' | 'riesgo';
  description: string;
  /** Mensaje genérico de confirmación del sistema simulado. */
  ack: string;
  /** Requiere nota obligatoria del participante (p.ej. qué reporta a 911). */
  requiresNote?: boolean;
}

/** Condición evaluada durante la simulación (por turno). */
export interface Condition {
  intent?: string | string[]; // alguna de estas intenciones en el turno actual
  action?: string; // acción ejecutada en este paso
  flag?: string | string[]; // todas activas
  notFlag?: string | string[]; // ninguna activa
  fact?: string | string[]; // hechos ya revelados
  minElapsed?: number; // segundos
  maxElapsed?: number;
  minRisk?: number;
  character?: string; // interlocutor activo
  difficulty?: Difficulty[];
  any?: Condition[];
  all?: Condition[];
}

export type Effect =
  | { type: 'reveal'; fact: string }
  | { type: 'say'; character: string; text: string }
  | { type: 'set'; flag: string; value?: boolean }
  | { type: 'risk'; delta: number }
  | { type: 'emotion'; character: string; value: Emotion }
  | { type: 'trigger'; event: string }
  | { type: 'disconnect'; character: string }
  | { type: 'reconnect'; character: string }
  | { type: 'end'; outcome?: string; reason: string }
  | { type: 'note'; text: string; severity?: 'info' | 'riesgo' | 'critico' }; // nota de sistema en la línea de tiempo

export interface Rule {
  id: string;
  when: Condition;
  effects: Effect[];
  /** Por defecto la regla se dispara una sola vez. */
  repeatable?: boolean;
  /** Línea si la condición vuelve a cumplirse tras haberse disparado. */
  repeatLine?: { character: string; text: string };
}

export interface ScenarioEvent {
  id: string;
  /** Se dispara automáticamente a los N segundos (escalado por dificultad). */
  at?: number;
  /** O cuando se cumpla esta condición (evaluada cada tick/turno). */
  when?: Condition;
  /** Solo en estas dificultades. */
  difficulty?: Difficulty[];
  channel: Channel;
  from: string;
  title: string;
  body: string;
  /** Si es una llamada entrante de otro personaje. */
  callFrom?: string;
  /** Imagen ficticia (descripción textual, sin fotografías reales). */
  imageCaption?: string;
  effects?: Effect[];
}

/** Verificación evaluada al final sobre todo el historial. */
export interface Check {
  fact?: string; // hecho revelado
  factWithin?: number; // ...antes de N segundos
  action?: string; // acción ejecutada
  within?: number; // ...antes de N segundos (escalado por dificultad)
  afterFact?: string | string[]; // la acción se ejecutó cuando ya se conocía(n) este(os) hecho(s)
  intent?: string; // el participante expresó esta intención alguna vez
  intentWithin?: number;
  flag?: string;
  minLogEntries?: number;
  firstLogWithin?: number;
  closure?: boolean; // capturó cierre/resumen del incidente
  outcome?: string;
  not?: Check;
  all?: Check[];
  any?: Check[];
}

export interface Criterion {
  id: string;
  competency: Competency;
  label: string;
  points: number;
  check: Check;
  /** Texto de recomendación si no se cumple. */
  recommendation?: string;
}

export interface CriticalError {
  id: string;
  label: string;
  /** Justificación operativa del por qué impide aprobar. */
  justification: string;
  check: Check; // se considera COMETIDO si el check se cumple
}

export interface Outcome {
  id: string;
  label: string;
  description: string;
  severity: 'estabilizado' | 'parcial' | 'agravado';
  when?: Check; // el primero que se cumpla; el último sin `when` es el valor por defecto
}

export interface Scenario {
  id: string;
  code: string; // p.ej. ESC-01
  name: string;
  category: string;
  risk: RiskLevel;
  summary: string;
  /** Contexto que el participante conoce al iniciar. */
  briefing: string;
  /** Contexto completo para el instructor (incluye información oculta). */
  instructorNotes: string;
  recommendedPositions: Position[];
  durationMin: number;
  modalities: Modality[];
  objectives: string[];
  expectedActions: string[];
  prohibitedActions: string[];
  characters: Character[];
  facts: Fact[];
  /** Intenciones propias del escenario (además de la biblioteca común). */
  intents?: IntentDef[];
  /** Acciones propias del escenario (además de la biblioteca común). */
  actions?: ActionDef[];
  rules: Rule[];
  events: ScenarioEvent[];
  escalation: { threshold: number; description: string; event?: string };
  stabilization: string;
  closure: string;
  initialFlags?: string[];
  initialRisk: number; // 0-100
  criteria: Criterion[];
  criticalErrors: CriticalError[];
  outcomes: Outcome[];
  trainingRecommendations: string[];
  /** false = especificado en catálogo, aún no jugable. */
  playable: boolean;
  version: number;
}

// ───────────────────────── Estado de sesión ─────────────────────────

export type TimelineEntry =
  | { t: number; kind: 'participant'; to: string; text: string; intents: string[] }
  | { t: number; kind: 'character'; from: string; text: string; guidance?: string[] }
  | { t: number; kind: 'action'; action: string; label: string; note?: string; factsKnown: string[] }
  | { t: number; kind: 'event'; event: string; channel: Channel; from: string; title: string; body: string; imageCaption?: string }
  | { t: number; kind: 'log'; text: string }
  | { t: number; kind: 'system'; text: string; severity: 'info' | 'riesgo' | 'critico' }
  | { t: number; kind: 'reveal'; fact: string; label: string };

export interface SessionConfig {
  difficulty: Difficulty;
  modality: Modality;
  durationMin: number;
  objectives?: string[];
}

export interface SessionState {
  scenarioId: string;
  scenarioVersion: number;
  config: SessionConfig;
  startedAt: number; // epoch ms
  elapsed: number; // segundos al último paso
  status: 'activa' | 'finalizada';
  activeCharacter: string;
  pendingCalls: string[];
  disconnected: string[];
  emotions: Record<string, Emotion>;
  flags: string[];
  risk: number;
  revealed: Record<string, number>; // factId -> segundo en que se obtuvo
  firedRules: string[];
  firedEvents: string[];
  intentsSeen: Record<string, number>; // intentId -> primer segundo
  actionsDone: Record<string, number>; // actionId -> primer segundo
  improperIntents: { intent: string; t: number; text: string }[];
  unanswered: number;
  fallbackIdx: Record<string, number>;
  timeline: TimelineEntry[];
  outcome?: string;
  endReason?: string;
  closureSummary?: string;
}

export interface Reply {
  character: string;
  /** Líneas canónicas que el personaje debe comunicar (guía para la IA / texto en demo). */
  lines: string[];
  emotion: Emotion;
  /** Hechos autorizados en este turno. */
  newFacts: string[];
  isFallback: boolean;
}

export interface StepResult {
  state: SessionState;
  replies: Reply[];
  newEntries: TimelineEntry[];
}

export interface EvaluationSettings {
  weights: Record<Competency, number>;
  passingScore: number;
}

export interface CriterionResult {
  id: string;
  label: string;
  competency: Competency;
  points: number;
  earned: boolean;
  recommendation?: string;
}

export interface EvaluationResult {
  score: number;
  passed: boolean;
  passingScore: number;
  byCompetency: Record<Competency, { earned: number; possible: number; weighted: number; weight: number }>;
  criteria: CriterionResult[];
  criticalErrors: { id: string; label: string; justification: string }[];
  improperConduct: { intent: string; label: string; t: number; text: string }[];
  infoObtained: { id: string; label: string; t: number }[];
  infoMissed: { id: string; label: string; critical: boolean }[];
  strengths: string[];
  errors: string[];
  goodDecisions: string[];
  badDecisions: string[];
  recommendations: string[];
  reinforcement?: string;
  outcome: Outcome;
  durationSec: number;
}
