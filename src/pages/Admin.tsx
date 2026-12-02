import { useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { DIFF_LABELS, MODALITY_LABELS, Modal } from '../components/Layout';
import { DEFAULT_SETTINGS } from '../engine/evaluate';
import { COMPETENCY_LABELS, POSITION_LABELS, type Competency, type Difficulty, type Modality, type Position } from '../engine/types';
import { useAuth } from '../lib/auth';
import { DEMO_MODE, repo } from '../lib/config';
import { fmtDate, fmtDuration, useAsync, useCatalog } from '../lib/hooks';
import { ROLE_LABELS, type AppSettings, type Profile, type ResultRecord, type Role } from '../lib/models';
import { LocalRepo, uid } from '../lib/repo';

// ───────────────────────── Filtros ─────────────────────────

interface Filters { region: string; site: string; position: string; participant: string; scenario: string; from: string; to: string; result: string }
const EMPTY: Filters = { region: '', site: '', position: '', participant: '', scenario: '', from: '', to: '', result: '' };

function applyFilters(rows: ResultRecord[], f: Filters) {
  return rows.filter((r) =>
    (!f.region || r.participant.region === f.region) &&
    (!f.site || r.participant.site === f.site) &&
    (!f.position || r.participant.position === f.position) &&
    (!f.participant || r.participantId === f.participant) &&
    (!f.scenario || r.scenarioId === f.scenario) &&
    (!f.from || r.endedAt.slice(0, 10) >= f.from) &&
    (!f.to || r.endedAt.slice(0, 10) <= f.to) &&
    (!f.result || (f.result === 'aprobado' ? r.passed : f.result === 'critico' ? r.criticalCount > 0 : !r.passed)),
  );
}

function FilterBar({ rows, f, set }: { rows: ResultRecord[]; f: Filters; set: (f: Filters) => void }) {
  const uniq = (xs: string[]) => [...new Set(xs.filter(Boolean))].sort();
  const people = new Map(rows.map((r) => [r.participantId, r.participant.name]));
  const scen = new Map(rows.map((r) => [r.scenarioId, r.scenarioName]));
  const sel = (k: keyof Filters, label: string, opts: [string, string][]) => (
    <select aria-label={label} value={f[k]} onChange={(e) => set({ ...f, [k]: e.target.value })}>
      <option value="">{label}: todos</option>
      {opts.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
    </select>
  );
  return (
    <div className="filters">
      {sel('region', 'Región', uniq(rows.map((r) => r.participant.region)).map((x) => [x, x]))}
      {sel('site', 'Instalación', uniq(rows.map((r) => r.participant.site)).map((x) => [x, x]))}
      {sel('position', 'Puesto', uniq(rows.map((r) => r.participant.position)).map((x) => [x, POSITION_LABELS[x as Position] ?? x]))}
      {sel('participant', 'Colaborador', [...people.entries()])}
      {sel('scenario', 'Escenario', [...scen.entries()])}
      {sel('result', 'Resultado', [['aprobado', 'Aprobado'], ['no', 'No aprobado'], ['critico', 'Con error crítico']])}
      <input type="date" aria-label="Desde" value={f.from} onChange={(e) => set({ ...f, from: e.target.value })} />
      <input type="date" aria-label="Hasta" value={f.to} onChange={(e) => set({ ...f, to: e.target.value })} />
      {JSON.stringify(f) !== JSON.stringify(EMPTY) && <button className="btn sm ghost" onClick={() => set(EMPTY)}>Limpiar filtros</button>}
    </div>
  );
}

// ───────────────────────── Panel ─────────────────────────

export function Dashboard() {
  const { data: rows, loading } = useAsync(() => repo.listResults());
  const [f, setF] = useState(EMPTY);
  const list = useMemo(() => applyFilters(rows ?? [], f), [rows, f]);

  const stats = useMemo(() => {
    const n = list.length;
    const comps = Object.keys(COMPETENCY_LABELS) as Competency[];
    const byComp = comps.map((c) => {
      const vals = list.map((r) => r.evaluation.byCompetency[c]).filter((b) => b && b.possible > 0);
      const pct = vals.length ? Math.round((vals.reduce((a, b) => a + b.earned / b.possible, 0) / vals.length) * 100) : null;
      return { c, pct };
    });
    const count = (xs: string[]) => [...xs.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map<string, number>())].sort((a, b) => b[1] - a[1]).slice(0, 6);
    const crit = count(list.flatMap((r) => r.evaluation.criticalErrors.map((c) => c.label)));
    const missed = count(list.flatMap((r) => r.evaluation.infoMissed.filter((m) => m.critical).map((m) => m.label)));
    const failedCrit = count(list.flatMap((r) => r.evaluation.criteria.filter((c) => !c.earned).map((c) => c.label)));
    const byScenario = [...new Set(list.map((r) => r.scenarioId))].map((id) => {
      const rs = list.filter((r) => r.scenarioId === id);
      return { id, name: rs[0].scenarioName, n: rs.length, avg: Math.round(rs.reduce((a, r) => a + r.score, 0) / rs.length), pass: Math.round((rs.filter((r) => r.passed).length / rs.length) * 100) };
    });
    return {
      n,
      avg: n ? Math.round(list.reduce((a, r) => a + r.score, 0) / n) : 0,
      pass: n ? Math.round((list.filter((r) => r.passed).length / n) * 100) : 0,
      withCrit: list.filter((r) => r.criticalCount > 0).length,
      byComp, crit, missed, failedCrit, byScenario,
    };
  }, [list]);

  if (loading) return <div className="empty">Cargando…</div>;
  const Bars = ({ items, tone }: { items: [string, number][]; tone?: string }) => {
    const max = Math.max(1, ...items.map((i) => i[1]));
    return items.length === 0 ? <p className="muted">Sin datos.</p> : (
      <div className="stack">
        {items.map(([label, v]) => (
          <div key={label} title={`${label}: ${v}`}>
            <div className="row between" style={{ fontSize: 13 }}><span>{label}</span><span className="mono muted">{v}</span></div>
            <div className={`bar ${tone ?? ''}`}><i style={{ width: `${(v / max) * 100}%` }} /></div>
          </div>
        ))}
      </div>
    );
  };
  return (
    <div>
      <div className="row between"><h1>Panel de resultados</h1><Link className="btn primary no-print" to="/asignar">Asignar evaluación</Link></div>
      <FilterBar rows={rows ?? []} f={f} set={setF} />
      {list.length === 0 && <div className="empty" style={{ marginBottom: 14 }}>Aún no hay evaluaciones con estos filtros. Asigne un ejercicio o realice una práctica desde el catálogo.</div>}
      <div className="grid g4">
        <div className="card kpi"><div className="v">{stats.n}</div><div className="l">Evaluaciones</div></div>
        <div className="card kpi"><div className="v">{stats.avg}</div><div className="l">Calificación promedio</div></div>
        <div className="card kpi"><div className="v">{stats.pass}%</div><div className="l">Tasa de aprobación</div></div>
        <div className="card kpi"><div className="v" style={{ color: stats.withCrit ? 'var(--red)' : undefined }}>{stats.withCrit}</div><div className="l">Con errores críticos</div></div>
      </div>
      <div className="grid g2" style={{ marginTop: 14 }}>
        <div className="card">
          <h3>Cumplimiento promedio por competencia</h3>
          <div className="stack">
            {stats.byComp.map(({ c, pct }) => (
              <div key={c} title={pct === null ? 'Sin datos' : `${pct}%`}>
                <div className="row between" style={{ fontSize: 13 }}><span>{COMPETENCY_LABELS[c]}</span><span className="mono muted">{pct === null ? '—' : `${pct}%`}</span></div>
                <div className={`bar ${pct !== null && pct < 60 ? 'amber' : ''}`}><i style={{ width: `${pct ?? 0}%` }} /></div>
              </div>
            ))}
          </div>
          <small>Las competencias por debajo de 60% se resaltan como debilidad del equipo.</small>
        </div>
        <div className="card"><h3>Errores críticos más frecuentes</h3><Bars items={stats.crit} tone="red" /></div>
        <div className="card"><h3>Criterios incumplidos con mayor frecuencia</h3><Bars items={stats.failedCrit} tone="amber" /></div>
        <div className="card"><h3>Información crítica omitida</h3><Bars items={stats.missed} tone="amber" /></div>
      </div>
      <div className="card table-wrap" style={{ marginTop: 14 }}>
        <h3>Comparativo por escenario</h3>
        <table>
          <thead><tr><th>Escenario</th><th>Evaluaciones</th><th>Promedio</th><th>Aprobación</th></tr></thead>
          <tbody>{stats.byScenario.map((s) => <tr key={s.id}><td>{s.name}</td><td className="mono">{s.n}</td><td className="mono">{s.avg}</td><td className="mono">{s.pass}%</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  );
}

// ───────────────────────── Resultados ─────────────────────────

export function Results() {
  const { data: rows, loading } = useAsync(() => repo.listResults());
  const [f, setF] = useState(EMPTY);
  const [compare, setCompare] = useState<string[]>([]);
  const loc = useLocation() as { state?: { flash?: string } };
  const list = useMemo(() => applyFilters(rows ?? [], f), [rows, f]);
  if (loading) return <div className="empty">Cargando…</div>;
  const toggle = (id: string) => setCompare((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id].slice(-3)));
  const cmp = (rows ?? []).filter((r) => compare.includes(r.id));
  const exportCsv = () => {
    const head = ['fecha', 'colaborador', 'puesto', 'region', 'instalacion', 'escenario', 'dificultad', 'duracion_seg', 'calificacion', 'resultado', 'errores_criticos', 'desenlace'];
    const lines = list.map((r) => [r.endedAt, r.participant.name, POSITION_LABELS[r.participant.position], r.participant.region, r.participant.site, r.scenarioName, r.difficulty, r.durationSec, r.score, r.passed ? 'aprobado' : 'no aprobado', r.criticalCount, r.outcome].map((v) => `"${String(v).replace(/"/g, '""')}"`).join(','));
    const blob = new Blob(['﻿' + [head.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `resultados-simulacion-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };
  return (
    <div>
      <div className="row between"><h1>Resultados y reportes</h1><button className="btn" onClick={exportCsv} disabled={!list.length}>Exportar CSV</button></div>
      {loc.state?.flash && <div className="banner info" style={{ marginBottom: 12 }}>{loc.state.flash}</div>}
      <FilterBar rows={rows ?? []} f={f} set={setF} />
      {cmp.length >= 2 && (
        <div className="card table-wrap" style={{ marginBottom: 14 }}>
          <h3>Comparación ({cmp.length})</h3>
          <table>
            <thead><tr><th>Concepto</th>{cmp.map((r) => <th key={r.id}>{r.participant.name}<br /><small>{fmtDate(r.endedAt)}</small></th>)}</tr></thead>
            <tbody>
              <tr><td>Escenario</td>{cmp.map((r) => <td key={r.id}>{r.scenarioName}</td>)}</tr>
              <tr><td>Calificación</td>{cmp.map((r) => <td key={r.id} className="mono">{r.score}</td>)}</tr>
              {(Object.keys(COMPETENCY_LABELS) as Competency[]).map((c) => (
                <tr key={c}><td>{COMPETENCY_LABELS[c]}</td>{cmp.map((r) => { const b = r.evaluation.byCompetency[c]; return <td key={r.id} className="mono">{b.possible ? `${Math.round((b.earned / b.possible) * 100)}%` : '—'}</td>; })}</tr>
              ))}
              <tr><td>Errores críticos</td>{cmp.map((r) => <td key={r.id}>{r.evaluation.criticalErrors.map((c) => c.label).join('; ') || '—'}</td>)}</tr>
              <tr><td>Desenlace</td>{cmp.map((r) => <td key={r.id}>{r.outcome}</td>)}</tr>
            </tbody>
          </table>
        </div>
      )}
      {list.length === 0 ? <div className="empty">Sin resultados.</div> : (
        <div className="card table-wrap">
          <table>
            <thead><tr><th>Comparar</th><th>Fecha</th><th>Colaborador</th><th>Escenario</th><th>Dur.</th><th>Calif.</th><th>Resultado</th><th>Críticos</th><th></th></tr></thead>
            <tbody>
              {list.map((r) => (
                <tr key={r.id}>
                  <td><input type="checkbox" style={{ width: 'auto' }} checked={compare.includes(r.id)} onChange={() => toggle(r.id)} aria-label="Comparar" /></td>
                  <td>{fmtDate(r.endedAt)}</td>
                  <td>{r.participant.name}<br /><small>{POSITION_LABELS[r.participant.position]} · {r.participant.site}</small></td>
                  <td>{r.scenarioName}<br /><small>{DIFF_LABELS[r.difficulty]}{r.conversationMode === 'demo' ? ' · demo' : ''}</small></td>
                  <td className="mono">{fmtDuration(r.durationSec)}</td>
                  <td className="mono">{r.score}</td>
                  <td>{r.passed ? <span className="badge green">Aprobado</span> : <span className="badge red">No aprobado</span>}</td>
                  <td>{r.criticalCount ? <span className="badge red">{r.criticalCount}</span> : '—'}</td>
                  <td><Link to={`/reporte/${r.id}`}>Reporte y transcripción</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

// ───────────────────────── Asignar ─────────────────────────

export function Assign() {
  const { user } = useAuth();
  const nav = useNavigate();
  const cat = useCatalog();
  const { data: people } = useAsync(() => repo.listProfiles());
  const { data: assignments, reload } = useAsync(() => repo.listAssignments());
  const [form, setForm] = useState({ scenarioId: '', participants: [] as string[], difficulty: 'intermedio' as Difficulty, modality: 'llamada' as Modality, durationMin: 0, objectives: '', dueDate: '', notes: '' });
  const [msg, setMsg] = useState('');
  const playable = (cat.data?.catalog ?? []).filter((s) => s.playable && 'rules' in s);
  const sc = cat.data?.find(form.scenarioId);
  const participants = (people ?? []).filter((p) => p.active);
  const submit = async () => {
    if (!user || !sc || form.participants.length === 0) return;
    for (const pid of form.participants) {
      await repo.saveAssignment({
        id: uid(), scenarioId: sc.id, participantId: pid, difficulty: form.difficulty, modality: form.modality, durationMin: form.durationMin || sc.durationMin,
        objectives: form.objectives.split('\n').map((o) => o.trim()).filter(Boolean), status: 'pendiente', isRecovery: false, createdBy: user.id,
        createdAt: new Date().toISOString(), dueDate: form.dueDate || undefined, notes: form.notes || undefined,
      });
    }
    await repo.audit({ id: user.id, name: user.name }, 'asignar_evaluacion', `${sc.code} → ${form.participants.length} colaborador(es)`);
    setMsg(`Evaluación asignada a ${form.participants.length} colaborador(es).`);
    setForm({ ...form, participants: [] });
    reload();
  };
  const name = (id: string) => people?.find((p) => p.id === id)?.name ?? id;
  return (
    <div>
      <h1>Asignar evaluación</h1>
      <div className="grid g2">
        <div className="card">
          <div className="field"><label>Escenario de crisis</label>
            <select value={form.scenarioId} onChange={(e) => setForm({ ...form, scenarioId: e.target.value, durationMin: 0 })}>
              <option value="">Seleccione…</option>
              {playable.map((s) => <option key={s.id} value={s.id}>{s.code} · {s.name}</option>)}
            </select>
          </div>
          {sc && <p className="muted" style={{ fontSize: 13 }}>{sc.summary} <br />Puestos recomendados: {sc.recommendedPositions.map((p) => POSITION_LABELS[p]).join(', ')}.</p>}
          <div className="grid g3">
            <div className="field"><label>Dificultad</label><select value={form.difficulty} onChange={(e) => setForm({ ...form, difficulty: e.target.value as Difficulty })}>{Object.entries(DIFF_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div className="field"><label>Modalidad</label><select value={form.modality} onChange={(e) => setForm({ ...form, modality: e.target.value as Modality })}>{(sc?.modalities ?? ['llamada', 'multicanal']).concat(['reunion'] as Modality[]).filter((v, i, a) => a.indexOf(v) === i).map((m) => <option key={m} value={m}>{MODALITY_LABELS[m]}</option>)}</select></div>
            <div className="field"><label>Duración (min)</label><input type="number" min={3} max={60} value={form.durationMin || sc?.durationMin || ''} onChange={(e) => setForm({ ...form, durationMin: Number(e.target.value) })} /></div>
          </div>
          <div className="field"><label>Objetivos de evaluación (uno por línea, opcional — los verá el participante)</label><textarea rows={3} value={form.objectives} onChange={(e) => setForm({ ...form, objectives: e.target.value })} placeholder={sc?.objectives.slice(0, 3).join('\n')} /></div>
          <div className="grid g2">
            <div className="field"><label>Fecha límite</label><input type="date" value={form.dueDate} onChange={(e) => setForm({ ...form, dueDate: e.target.value })} /></div>
            <div className="field"><label>Notas internas</label><input value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></div>
          </div>
          <small>La modalidad "Reunión virtual" presenta a los personajes en una sala de crisis simulada en la que usted elige a quién se dirige.</small>
        </div>
        <div className="card">
          <label>Participantes ({form.participants.length} seleccionados)</label>
          <div style={{ maxHeight: 340, overflowY: 'auto', border: '1px solid var(--line)', borderRadius: 8 }}>
            {participants.map((p) => (
              <label key={p.id} className="row" style={{ padding: '8px 10px', borderBottom: '1px solid var(--line)', margin: 0, cursor: 'pointer', color: 'var(--text)' }}>
                <input type="checkbox" style={{ width: 'auto' }} checked={form.participants.includes(p.id)} onChange={(e) => setForm({ ...form, participants: e.target.checked ? [...form.participants, p.id] : form.participants.filter((x) => x !== p.id) })} />
                <span>{p.name}<br /><small>{POSITION_LABELS[p.position]} · {p.region} / {p.site} · {ROLE_LABELS[p.role]}</small></span>
              </label>
            ))}
          </div>
          {msg && <div className="banner info" style={{ marginTop: 10 }}>{msg}</div>}
          <div className="row" style={{ marginTop: 12 }}>
            <button className="btn primary" disabled={!sc || form.participants.length === 0} onClick={submit}>Asignar</button>
            {sc && <button className="btn" onClick={() => nav(`/practica/${sc.id}?d=${form.difficulty}&m=${form.modality}`)}>Probar como instructor</button>}
          </div>
        </div>
      </div>
      <div className="card table-wrap" style={{ marginTop: 14 }}>
        <h3>Asignaciones recientes</h3>
        <table>
          <thead><tr><th>Fecha</th><th>Colaborador</th><th>Escenario</th><th>Dificultad</th><th>Estatus</th></tr></thead>
          <tbody>
            {(assignments ?? []).slice(0, 30).map((a) => (
              <tr key={a.id}><td>{fmtDate(a.createdAt)}</td><td>{name(a.participantId)}</td><td>{cat.data?.find(a.scenarioId)?.code ?? a.scenarioId}{a.isRecovery && ' · recuperación'}</td><td>{DIFF_LABELS[a.difficulty]}</td>
                <td><span className={`badge ${a.status === 'completada' ? 'green' : a.status === 'en_curso' ? 'amber' : ''}`}>{a.status.replace('_', ' ')}</span></td></tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

// ───────────────────────── Colaboradores ─────────────────────────

const blankProfile = (): Profile => ({ id: '', name: '', email: '', role: 'participante', position: 'guardia', region: '', site: '', active: true });

export function Collaborators() {
  const { user, can } = useAuth();
  const { data, reload } = useAsync(() => repo.listProfiles());
  const [edit, setEdit] = useState<Profile | null>(null);
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [q, setQ] = useState('');
  const save = async () => {
    if (!edit || !user) return;
    setErr('');
    try {
      if (!edit.name.trim() || !/^\S+@\S+\.\S+$/.test(edit.email)) throw new Error('Nombre y correo válido son obligatorios.');
      if (!can('admin') && edit.role !== 'participante') throw new Error('Solo el Administrador puede asignar roles distintos a Participante.');
      if (edit.id) await repo.upsertProfile(edit);
      else await repo.createUser({ ...edit }, password || undefined);
      await repo.audit({ id: user.id, name: user.name }, edit.id ? 'editar_colaborador' : 'crear_colaborador', `${edit.email} (${edit.role})`);
      setEdit(null);
      setPassword('');
      reload();
    } catch (e) {
      setErr((e as Error).message);
    }
  };
  const list = (data ?? []).filter((p) => !q || `${p.name} ${p.email} ${p.site} ${p.region}`.toLowerCase().includes(q.toLowerCase()));
  return (
    <div>
      <div className="row between"><h1>Colaboradores</h1><button className="btn primary" onClick={() => setEdit(blankProfile())} disabled={!DEMO_MODE && !can('admin')} title={!DEMO_MODE && !can('admin') ? 'Solo el Administrador crea cuentas' : ''}>Agregar colaborador</button></div>
      <input placeholder="Buscar por nombre, correo, región o instalación" value={q} onChange={(e) => setQ(e.target.value)} style={{ marginBottom: 12 }} />
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Nombre</th><th>Puesto</th><th>Región / Instalación</th><th>Rol</th><th>Estatus</th><th></th></tr></thead>
          <tbody>
            {list.map((p) => (
              <tr key={p.id}>
                <td>{p.name}<br /><small>{p.email}</small></td>
                <td>{POSITION_LABELS[p.position]}</td>
                <td>{p.region} / {p.site}</td>
                <td>{ROLE_LABELS[p.role]}</td>
                <td>{p.active ? <span className="badge green">Activo</span> : <span className="badge">Inactivo</span>}</td>
                <td>{(can('admin') || p.role === 'participante') && <button className="btn sm" onClick={() => setEdit({ ...p })}>Editar</button>}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {edit && (
        <Modal title={edit.id ? 'Editar colaborador' : 'Nuevo colaborador'} onClose={() => setEdit(null)}>
          <div className="field"><label>Nombre completo</label><input value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} maxLength={120} /></div>
          <div className="field"><label>Correo</label><input type="email" autoComplete="off" name="collaborator-email" value={edit.email} disabled={!!edit.id && !DEMO_MODE} onChange={(e) => setEdit({ ...edit, email: e.target.value })} maxLength={200} /></div>
          <div className="grid g2">
            <div className="field"><label>Puesto</label><select value={edit.position} onChange={(e) => setEdit({ ...edit, position: e.target.value as Position })}>{Object.entries(POSITION_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div className="field"><label>Rol en la plataforma</label><select value={edit.role} disabled={!can('admin')} onChange={(e) => setEdit({ ...edit, role: e.target.value as Role })}>{Object.entries(ROLE_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select></div>
            <div className="field"><label>Región</label><input value={edit.region} autoComplete="off" name="region-name" onChange={(e) => setEdit({ ...edit, region: e.target.value })} maxLength={80} /></div>
            <div className="field"><label>Instalación</label><input value={edit.site} autoComplete="off" name="site-name" onChange={(e) => setEdit({ ...edit, site: e.target.value })} maxLength={120} /></div>
          </div>
          {!edit.id && !DEMO_MODE && <div className="field"><label>Contraseña inicial (opcional, mín. 10; si se omite se envía invitación por correo)</label><input type="password" autoComplete="new-password" name="new-collaborator-password" value={password} onChange={(e) => setPassword(e.target.value)} /></div>}
          <label className="row" style={{ color: 'var(--text)' }}><input type="checkbox" style={{ width: 'auto' }} checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Activo</label>
          {err && <div className="banner" style={{ marginTop: 8 }}>{err}</div>}
          <div className="row" style={{ marginTop: 12 }}><button className="btn primary" onClick={save}>Guardar</button><button className="btn ghost" onClick={() => setEdit(null)}>Cancelar</button></div>
        </Modal>
      )}
    </div>
  );
}

// ───────────────────────── Configuración ─────────────────────────

export function Settings() {
  const { user } = useAuth();
  const { data, reload } = useAsync(() => repo.getSettings());
  const [s, setS] = useState<AppSettings | null>(null);
  const [msg, setMsg] = useState('');
  const cur = s ?? data;
  if (!cur) return <div className="empty">Cargando…</div>;
  const total = Object.values(cur.weights).reduce((a, b) => a + Number(b || 0), 0);
  const save = async () => {
    if (!user || !s) return;
    await repo.saveSettings(s);
    await repo.audit({ id: user.id, name: user.name }, 'configuracion', `Ponderación ${JSON.stringify(s.weights)}; mínimo ${s.passingScore}; retención ${s.retentionDays} días`);
    setMsg('Configuración guardada.');
    setS(null);
    reload();
  };
  const purge = async () => {
    const n = await repo.purgeExpiredTranscripts();
    if (user) await repo.audit({ id: user.id, name: user.name }, 'depurar_transcripciones', `${n} resultados depurados`);
    setMsg(`${n} resultado(s) depurado(s).`);
  };
  return (
    <div style={{ maxWidth: 760 }}>
      <h1>Configuración de evaluación</h1>
      <div className="card">
        <h3>Ponderación por competencia</h3>
        <div className="grid g3">
          {(Object.keys(COMPETENCY_LABELS) as Competency[]).map((c) => (
            <div className="field" key={c}><label>{COMPETENCY_LABELS[c]}</label><input type="number" min={0} max={100} value={cur.weights[c]} onChange={(e) => setS({ ...cur, weights: { ...cur.weights, [c]: Number(e.target.value) } })} /></div>
          ))}
        </div>
        <p className={total === 100 ? 'muted' : ''} style={{ color: total === 100 ? undefined : 'var(--amber)' }}>Suma: {total}. {total !== 100 && 'Se recomienda que sume 100 (la calificación se normaliza de todas formas).'}</p>
        <button className="btn sm ghost" onClick={() => setS({ ...cur, weights: { ...DEFAULT_SETTINGS.weights } })}>Restablecer propuesta inicial</button>
      </div>
      <div className="card">
        <div className="grid g2">
          <div className="field"><label>Calificación mínima aprobatoria</label><input type="number" min={0} max={100} value={cur.passingScore} onChange={(e) => setS({ ...cur, passingScore: Number(e.target.value) })} /></div>
          <div className="field"><label>Retención de transcripciones (días)</label><input type="number" min={7} max={3650} value={cur.retentionDays} onChange={(e) => setS({ ...cur, retentionDays: Number(e.target.value) })} /></div>
        </div>
        <small>Los errores críticos impiden aprobar sin importar la calificación. Al vencer la retención se depura la conversación y la bitácora; se conservan calificación y evaluación.</small>
      </div>
      {msg && <div className="banner info" style={{ marginTop: 12 }}>{msg}</div>}
      <div className="row" style={{ marginTop: 12 }}>
        <button className="btn primary" onClick={save} disabled={!s}>Guardar</button>
        <button className="btn" onClick={purge}>Aplicar retención ahora</button>
        {DEMO_MODE && <button className="btn danger" onClick={() => { if (confirm('¿Borrar todos los datos de demostración de este navegador?')) { (repo as LocalRepo).reset(); location.reload(); } }}>Restablecer datos demo</button>}
      </div>
    </div>
  );
}

// ───────────────────────── Auditoría ─────────────────────────

export function Audit() {
  const { data } = useAsync(() => repo.listAudit());
  return (
    <div>
      <h1>Registro de actividad</h1>
      <div className="card table-wrap">
        <table>
          <thead><tr><th>Fecha</th><th>Usuario</th><th>Acción</th><th>Detalle</th></tr></thead>
          <tbody>{(data ?? []).map((a) => <tr key={a.id}><td>{fmtDate(a.at)}</td><td>{a.userName}</td><td><span className="badge">{a.action}</span></td><td>{a.detail}</td></tr>)}</tbody>
        </table>
        {data?.length === 0 && <div className="empty">Sin registros.</div>}
      </div>
    </div>
  );
}
