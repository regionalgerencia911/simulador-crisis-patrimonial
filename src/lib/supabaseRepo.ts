import type { SupabaseClient } from '@supabase/supabase-js';
import type { AppSettings, Assignment, AuditEntry, CustomScenario, Profile, ResultRecord } from './models';
import { DEFAULT_APP_SETTINGS, stripTranscript, type Repo } from './repo';

/* Mapeo camelCase (app) ⇄ snake_case (Postgres). Las políticas RLS del esquema
   (supabase/migrations/0001_init.sql) determinan qué filas ve cada rol. */

const toProfile = (r: any): Profile => ({ id: r.id, name: r.name, email: r.email, role: r.role, position: r.position, region: r.region ?? '', site: r.site ?? '', active: r.active });
const fromProfile = (p: Profile) => ({ id: p.id, name: p.name, email: p.email, role: p.role, position: p.position, region: p.region, site: p.site, active: p.active });

const toAssignment = (r: any): Assignment => ({
  id: r.id, scenarioId: r.scenario_id, participantId: r.participant_id, difficulty: r.difficulty, modality: r.modality, durationMin: r.duration_min,
  objectives: r.objectives ?? [], status: r.status, isRecovery: r.is_recovery, parentResultId: r.parent_result_id ?? undefined, createdBy: r.created_by,
  createdAt: r.created_at, dueDate: r.due_date ?? undefined, notes: r.notes ?? undefined,
});
const fromAssignment = (a: Assignment) => ({
  id: a.id, scenario_id: a.scenarioId, participant_id: a.participantId, difficulty: a.difficulty, modality: a.modality, duration_min: a.durationMin,
  objectives: a.objectives, status: a.status, is_recovery: a.isRecovery, parent_result_id: a.parentResultId ?? null, created_by: a.createdBy,
  created_at: a.createdAt, due_date: a.dueDate ?? null, notes: a.notes ?? null,
});

const toResult = (r: any): ResultRecord => ({
  id: r.id, assignmentId: r.assignment_id, participantId: r.participant_id, participant: r.participant, scenarioId: r.scenario_id, scenarioName: r.scenario_name,
  difficulty: r.difficulty, startedAt: r.started_at, endedAt: r.ended_at, durationSec: r.duration_sec, score: r.score, passed: r.passed, outcome: r.outcome,
  criticalCount: r.critical_count, evaluation: r.evaluation, state: r.state, conversationMode: r.conversation_mode, transcriptPurged: r.transcript_purged,
});
const fromResult = (r: ResultRecord) => ({
  id: r.id, assignment_id: r.assignmentId, participant_id: r.participantId, participant: r.participant, region: r.participant.region, site: r.participant.site,
  scenario_id: r.scenarioId, scenario_name: r.scenarioName, difficulty: r.difficulty, started_at: r.startedAt, ended_at: r.endedAt, duration_sec: r.durationSec,
  score: r.score, passed: r.passed, outcome: r.outcome, critical_count: r.criticalCount, evaluation: r.evaluation, state: r.state,
  conversation_mode: r.conversationMode, transcript_purged: !!r.transcriptPurged,
});

function must<T>(res: { data: T | null; error: any }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

export class SupabaseRepo implements Repo {
  kind = 'supabase' as const;
  constructor(private sb: SupabaseClient) {}

  async listProfiles() { return must(await this.sb.from('profiles').select('*').order('name')).map(toProfile); }
  async getProfile(id: string) {
    const d = must(await this.sb.from('profiles').select('*').eq('id', id).maybeSingle());
    return d ? toProfile(d) : undefined;
  }
  async upsertProfile(p: Profile) { must(await this.sb.from('profiles').upsert(fromProfile(p))); }

  /** Crea la cuenta de acceso vía función segura (requiere rol administrador). */
  async createUser(p: Omit<Profile, 'id'>, password?: string) {
    const { data: s } = await this.sb.auth.getSession();
    const res = await fetch('/api/admin-users', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${s.session?.access_token ?? ''}` },
      body: JSON.stringify({ ...p, password }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(body.error ?? `Error ${res.status}`);
    return body.profile as Profile;
  }

  async listAssignments(filter?: { participantId?: string }) {
    let q = this.sb.from('assignments').select('*').order('created_at', { ascending: false });
    if (filter?.participantId) q = q.eq('participant_id', filter.participantId);
    return must(await q).map(toAssignment);
  }
  async getAssignment(id: string) {
    const d = must(await this.sb.from('assignments').select('*').eq('id', id).maybeSingle());
    return d ? toAssignment(d) : undefined;
  }
  async saveAssignment(a: Assignment) { must(await this.sb.from('assignments').upsert(fromAssignment(a))); }

  async listResults(filter?: { participantId?: string }) {
    let q = this.sb.from('results').select('*').order('ended_at', { ascending: false }).limit(1000);
    if (filter?.participantId) q = q.eq('participant_id', filter.participantId);
    return must(await q).map(toResult);
  }
  async getResult(id: string) {
    const d = must(await this.sb.from('results').select('*').eq('id', id).maybeSingle());
    return d ? toResult(d) : undefined;
  }
  async saveResult(r: ResultRecord) { must(await this.sb.from('results').upsert(fromResult(r))); }

  async getSettings(): Promise<AppSettings> {
    const d: any = must(await this.sb.from('settings').select('*').eq('id', 1).maybeSingle());
    return d ? { ...DEFAULT_APP_SETTINGS, ...d.data } : DEFAULT_APP_SETTINGS;
  }
  async saveSettings(s: AppSettings) { must(await this.sb.from('settings').upsert({ id: 1, data: s })); }

  async listCustomScenarios(): Promise<CustomScenario[]> {
    return must(await this.sb.from('custom_scenarios').select('*')).map((r: any) => ({ id: r.id, scenario: r.scenario, active: r.active, updatedAt: r.updated_at }));
  }
  async saveCustomScenario(c: CustomScenario) {
    must(await this.sb.from('custom_scenarios').upsert({ id: c.id, scenario: c.scenario, active: c.active, updated_at: c.updatedAt }));
  }
  async deleteCustomScenario(id: string) { must(await this.sb.from('custom_scenarios').delete().eq('id', id)); }

  async audit(user: { id: string; name: string }, action: string, detail: string) {
    await this.sb.from('audit_log').insert({ user_id: user.id, user_name: user.name, action, detail: detail.slice(0, 2000) });
  }
  async listAudit(): Promise<AuditEntry[]> {
    return must(await this.sb.from('audit_log').select('*').order('at', { ascending: false }).limit(500)).map((r: any) => ({
      id: String(r.id), at: r.at, userId: r.user_id, userName: r.user_name, action: r.action, detail: r.detail,
    }));
  }
  async purgeExpiredTranscripts() {
    const s = await this.getSettings();
    const limit = new Date(Date.now() - s.retentionDays * 86400000).toISOString();
    const rows = must(await this.sb.from('results').select('*').lt('ended_at', limit).eq('transcript_purged', false)).map(toResult);
    for (const r of rows) await this.saveResult(stripTranscript(r));
    return rows.length;
  }
}
