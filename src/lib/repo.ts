import { DEFAULT_SETTINGS } from '../engine/evaluate';
import type { AppSettings, Assignment, AuditEntry, CustomScenario, Profile, ResultRecord } from './models';

/** Capa de datos: misma interfaz para modo demostración (navegador) y Supabase. */
export interface Repo {
  kind: 'local' | 'supabase';
  listProfiles(): Promise<Profile[]>;
  getProfile(id: string): Promise<Profile | undefined>;
  upsertProfile(p: Profile): Promise<void>;
  createUser(p: Omit<Profile, 'id'>, password?: string): Promise<Profile>;
  listAssignments(filter?: { participantId?: string }): Promise<Assignment[]>;
  getAssignment(id: string): Promise<Assignment | undefined>;
  saveAssignment(a: Assignment): Promise<void>;
  listResults(filter?: { participantId?: string }): Promise<ResultRecord[]>;
  getResult(id: string): Promise<ResultRecord | undefined>;
  saveResult(r: ResultRecord): Promise<void>;
  getSettings(): Promise<AppSettings>;
  saveSettings(s: AppSettings): Promise<void>;
  listCustomScenarios(): Promise<CustomScenario[]>;
  saveCustomScenario(c: CustomScenario): Promise<void>;
  deleteCustomScenario(id: string): Promise<void>;
  audit(user: { id: string; name: string }, action: string, detail: string): Promise<void>;
  listAudit(): Promise<AuditEntry[]>;
  purgeExpiredTranscripts(): Promise<number>;
}

export const DEFAULT_APP_SETTINGS: AppSettings = { ...DEFAULT_SETTINGS, retentionDays: 180, disabledScenarios: [] };

export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36);

/** Elimina el contenido conversacional conservando la evaluación (política de retención). */
export function stripTranscript(r: ResultRecord): ResultRecord {
  return {
    ...r,
    transcriptPurged: true,
    state: {
      ...r.state,
      closureSummary: '[depurado por política de retención]',
      timeline: r.state.timeline.map((e) =>
        e.kind === 'participant' || e.kind === 'character' || e.kind === 'log' ? { ...e, text: '[depurado]' } : e,
      ),
    },
  };
}

// ───────────────────── Modo demostración (localStorage) ─────────────────────

const KEY = 'csecp.v1';

interface Store {
  profiles: Profile[];
  assignments: Assignment[];
  results: ResultRecord[];
  settings: AppSettings;
  custom: CustomScenario[];
  audit: AuditEntry[];
}

export const DEMO_PROFILES: Profile[] = [
  { id: 'u-admin', name: 'Admin Demo', email: 'admin@demo.local', role: 'admin', position: 'gerente_regional', region: 'Noreste', site: 'Oficina Regional', active: true },
  { id: 'u-instr', name: 'Instructora Demo (Mariana Treviño)', email: 'instructor@demo.local', role: 'instructor', position: 'jefe_seguridad', region: 'Noreste', site: 'Oficina Regional', active: true },
  { id: 'u-ger', name: 'Gerente Demo (Óscar Villalobos)', email: 'gerente@demo.local', role: 'gerente', position: 'gerente_regional', region: 'Noreste', site: 'Oficina Regional', active: true },
  { id: 'u-p1', name: 'Participante Demo (Carlos Méndez)', email: 'participante@demo.local', role: 'participante', position: 'operador_monitoreo', region: 'Noreste', site: 'CEDIS Norte', active: true },
  { id: 'u-p2', name: 'Laura Ríos', email: 'laura.rios@demo.local', role: 'participante', position: 'supervisor', region: 'Noreste', site: 'CEDIS Poniente', active: true },
  { id: 'u-p3', name: 'Jorge Salazar', email: 'jorge.salazar@demo.local', role: 'participante', position: 'guardia', region: 'Centro', site: 'Planta Norte', active: true },
];

function seed(): Store {
  const now = new Date().toISOString();
  return {
    profiles: DEMO_PROFILES,
    assignments: [
      { id: uid(), scenarioId: 'esc01-privacion-libertad', participantId: 'u-p1', difficulty: 'intermedio', modality: 'llamada', durationMin: 15, objectives: [], status: 'pendiente', isRecovery: false, createdBy: 'u-instr', createdAt: now },
      { id: uid(), scenarioId: 'esc13-extorsion-telefonica', participantId: 'u-p1', difficulty: 'basico', modality: 'multicanal', durationMin: 10, objectives: [], status: 'pendiente', isRecovery: false, createdBy: 'u-instr', createdAt: now },
    ],
    results: [],
    settings: DEFAULT_APP_SETTINGS,
    custom: [],
    audit: [],
  };
}

export class LocalRepo implements Repo {
  kind = 'local' as const;
  private load(): Store {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) return { ...seed(), ...JSON.parse(raw) };
    } catch {
      /* almacenamiento no disponible */
    }
    const s = seed();
    this.save(s);
    return s;
  }
  private save(s: Store) {
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      /* sin persistencia */
    }
  }
  private mut(fn: (s: Store) => void) {
    const s = this.load();
    fn(s);
    this.save(s);
  }
  reset() {
    this.save(seed());
  }
  async listProfiles() { return this.load().profiles; }
  async getProfile(id: string) { return this.load().profiles.find((p) => p.id === id); }
  async upsertProfile(p: Profile) {
    this.mut((s) => {
      const i = s.profiles.findIndex((x) => x.id === p.id);
      if (i >= 0) s.profiles[i] = p;
      else s.profiles.push(p);
    });
  }
  async createUser(p: Omit<Profile, 'id'>) {
    const prof = { ...p, id: uid() };
    await this.upsertProfile(prof);
    return prof;
  }
  async listAssignments(filter?: { participantId?: string }) {
    return this.load().assignments.filter((a) => !filter?.participantId || a.participantId === filter.participantId).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  async getAssignment(id: string) { return this.load().assignments.find((a) => a.id === id); }
  async saveAssignment(a: Assignment) {
    this.mut((s) => {
      const i = s.assignments.findIndex((x) => x.id === a.id);
      if (i >= 0) s.assignments[i] = a;
      else s.assignments.push(a);
    });
  }
  async listResults(filter?: { participantId?: string }) {
    return this.load().results.filter((r) => !filter?.participantId || r.participantId === filter.participantId).sort((a, b) => b.endedAt.localeCompare(a.endedAt));
  }
  async getResult(id: string) { return this.load().results.find((r) => r.id === id); }
  async saveResult(r: ResultRecord) {
    this.mut((s) => {
      const i = s.results.findIndex((x) => x.id === r.id);
      if (i >= 0) s.results[i] = r;
      else s.results.push(r);
    });
  }
  async getSettings() { return { ...DEFAULT_APP_SETTINGS, ...this.load().settings }; }
  async saveSettings(st: AppSettings) { this.mut((s) => (s.settings = st)); }
  async listCustomScenarios() { return this.load().custom; }
  async saveCustomScenario(c: CustomScenario) {
    this.mut((s) => {
      const i = s.custom.findIndex((x) => x.id === c.id);
      if (i >= 0) s.custom[i] = c;
      else s.custom.push(c);
    });
  }
  async deleteCustomScenario(id: string) { this.mut((s) => (s.custom = s.custom.filter((c) => c.id !== id))); }
  async audit(user: { id: string; name: string }, action: string, detail: string) {
    this.mut((s) => {
      s.audit.unshift({ id: uid(), at: new Date().toISOString(), userId: user.id, userName: user.name, action, detail });
      s.audit = s.audit.slice(0, 1000);
    });
  }
  async listAudit() { return this.load().audit; }
  async purgeExpiredTranscripts() {
    let n = 0;
    this.mut((s) => {
      const limit = Date.now() - s.settings.retentionDays * 86400000;
      s.results = s.results.map((r) => {
        if (!r.transcriptPurged && new Date(r.endedAt).getTime() < limit) {
          n++;
          return stripTranscript(r);
        }
        return r;
      });
    });
    return n;
  }
}
