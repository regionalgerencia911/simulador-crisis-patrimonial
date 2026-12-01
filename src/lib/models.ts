import type { Difficulty, EvaluationResult, EvaluationSettings, Modality, Position, Scenario, SessionState } from '../engine/types';

export type Role = 'admin' | 'instructor' | 'gerente' | 'participante';

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrador',
  instructor: 'Instructor',
  gerente: 'Gerente',
  participante: 'Participante',
};

export interface Profile {
  id: string;
  name: string;
  email: string;
  role: Role;
  position: Position;
  region: string;
  site: string;
  active: boolean;
}

export interface Assignment {
  id: string;
  scenarioId: string;
  participantId: string;
  difficulty: Difficulty;
  modality: Modality;
  durationMin: number;
  objectives: string[];
  status: 'pendiente' | 'en_curso' | 'completada';
  isRecovery: boolean;
  parentResultId?: string;
  createdBy: string;
  createdAt: string;
  dueDate?: string;
  notes?: string;
}

export interface ResultRecord {
  id: string;
  assignmentId: string | null;
  participantId: string;
  participant: { name: string; position: Position; region: string; site: string };
  scenarioId: string;
  scenarioName: string;
  difficulty: Difficulty;
  startedAt: string;
  endedAt: string;
  durationSec: number;
  score: number;
  passed: boolean;
  outcome: string;
  criticalCount: number;
  evaluation: EvaluationResult;
  state: SessionState;
  conversationMode: 'ia' | 'demo';
  transcriptPurged?: boolean;
}

export interface AppSettings extends EvaluationSettings {
  retentionDays: number;
  disabledScenarios: string[];
}

export interface AuditEntry {
  id: string;
  at: string;
  userId: string;
  userName: string;
  action: string;
  detail: string;
}

export interface CustomScenario {
  id: string;
  scenario: Scenario;
  active: boolean;
  updatedAt: string;
}
