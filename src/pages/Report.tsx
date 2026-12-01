import { Link, useNavigate, useParams } from 'react-router-dom';
import { DIFF_LABELS } from '../components/Layout';
import { charName } from '../engine/engine';
import { COMPETENCY_LABELS, POSITION_LABELS, type Competency, type Scenario, type TimelineEntry } from '../engine/types';
import { useAuth } from '../lib/auth';
import { repo } from '../lib/config';
import { fmtDate, fmtDuration, useAsync, useCatalog } from '../lib/hooks';
import { uid } from '../lib/repo';

const CHANNEL_LABEL: Record<string, string> = { llamada: 'Llamada', mensaje: 'Mensaje', alerta: 'Alerta', reporte: 'Reporte', autoridad: 'Autoridad (sim.)', monitoreo: 'Monitoreo', foto: 'Imagen', sistema: 'Sistema' };

function describe(e: TimelineEntry, sc?: Scenario): { tipo: string; texto: string } {
  const name = (id: string) => (sc ? charName(sc, id) : id);
  switch (e.kind) {
    case 'participant': return { tipo: 'Participante', texto: `→ ${name(e.to)}: ${e.text}` };
    case 'character': return { tipo: name(e.from), texto: e.text };
    case 'action': return { tipo: 'Acción', texto: `${e.label}${e.note ? ` — "${e.note}"` : ''}` };
    case 'event': return { tipo: CHANNEL_LABEL[e.channel] ?? e.channel, texto: `${e.title}: ${e.body}` };
    case 'log': return { tipo: 'Bitácora', texto: e.text };
    case 'reveal': return { tipo: 'Información obtenida', texto: e.label };
    case 'system': return { tipo: e.severity === 'critico' ? 'Sistema · crítico' : e.severity === 'riesgo' ? 'Sistema · riesgo' : 'Sistema', texto: e.text };
  }
}

export default function Report() {
  const { id } = useParams();
  const nav = useNavigate();
  const { user, can } = useAuth();
  const cat = useCatalog();
  const { data: r, loading, error } = useAsync(() => repo.getResult(id!), [id]);

  if (loading || cat.loading) return <div className="empty">Cargando reporte…</div>;
  if (error || !r) return <div className="banner">{error ?? 'Reporte no encontrado o sin permisos.'}</div>;
  const sc = cat.data?.find(r.scenarioId);
  const ev = r.evaluation;
  const transcript = r.state.timeline.filter((e) => e.kind === 'participant' || e.kind === 'character');
  const isStaff = can('admin', 'instructor');

  const assignRecovery = async () => {
    if (!user) return;
    await repo.saveAssignment({
      id: uid(), scenarioId: r.scenarioId, participantId: r.participantId, difficulty: r.difficulty, modality: r.state.config.modality,
      durationMin: r.state.config.durationMin, objectives: ev.recommendations.slice(0, 4), status: 'pendiente', isRecovery: true, parentResultId: r.id,
      createdBy: user.id, createdAt: new Date().toISOString(), dueDate: new Date(Date.now() + 15 * 86400000).toISOString().slice(0, 10),
    });
    await repo.audit({ id: user.id, name: user.name }, 'asignar_recuperacion', `${r.participant.name} · ${r.scenarioName}`);
    alertDone();
  };
  const alertDone = () => nav('/resultados', { state: { flash: 'Evaluación de recuperación asignada.' } });

  return (
    <div>
      <div className="row between no-print" style={{ marginBottom: 12 }}>
        <Link to={isStaff || can('gerente') ? '/resultados' : '/mis-evaluaciones'}>← Volver</Link>
        <div className="row">
          {isStaff && !ev.passed && <button className="btn" onClick={assignRecovery}>Asignar evaluación de recuperación</button>}
          <button className="btn primary" onClick={() => window.print()} title="Abre el diálogo de impresión: elija 'Guardar como PDF'">Exportar PDF</button>
        </div>
      </div>

      <article className="report">
        <div className="rhead">
          <div>
            <div className="muted" style={{ fontSize: 12, letterSpacing: '.08em', textTransform: 'uppercase' }}>Reporte individual de simulación de crisis</div>
            <h1 style={{ fontSize: '1.5rem', margin: '4px 0' }}>{r.scenarioName}</h1>
            <div className="muted">
              {r.participant.name} · {POSITION_LABELS[r.participant.position]} · {r.participant.region} / {r.participant.site}
            </div>
            <div className="muted">
              {fmtDate(r.endedAt)} · Duración {fmtDuration(r.durationSec)} · Dificultad {DIFF_LABELS[r.difficulty]} · Conversación: {r.conversationMode === 'ia' ? 'IA (Claude)' : 'modo demostración'}
            </div>
          </div>
          <div style={{ textAlign: 'right' }}>
            <div className="score">{ev.score}<span style={{ fontSize: '1rem', fontWeight: 600 }}>/100</span></div>
            <div className={`verdict ${ev.passed ? 'ok' : 'no'}`}>{ev.passed ? 'APROBADO' : 'NO APROBADO'}</div>
            <div className="muted" style={{ fontSize: 12, marginTop: 4 }}>Mínimo aprobatorio: {ev.passingScore}</div>
          </div>
        </div>

        {ev.criticalErrors.length > 0 && (
          <div className="sec">
            <h2>Errores críticos ({ev.criticalErrors.length})</h2>
            {ev.criticalErrors.map((c) => (
              <div key={c.id} className="crit"><b>{c.label}</b><div className="muted" style={{ fontSize: 13 }}>{c.justification}</div></div>
            ))}
            <small>Un error crítico impide aprobar independientemente de la calificación numérica.</small>
          </div>
        )}

        <div className="sec">
          <h2>Desenlace de la crisis</h2>
          <p><b>{ev.outcome.label}.</b> {ev.outcome.description}</p>
        </div>

        <div className="sec">
          <h2>Competencias evaluadas</h2>
          <table>
            <thead><tr><th>Competencia</th><th style={{ width: '40%' }}>Cumplimiento</th><th>Puntos</th><th>Aporte</th></tr></thead>
            <tbody>
              {(Object.keys(COMPETENCY_LABELS) as Competency[]).map((c) => {
                const b = ev.byCompetency[c];
                const pct = b.possible ? Math.round((b.earned / b.possible) * 100) : 0;
                return (
                  <tr key={c}>
                    <td>{COMPETENCY_LABELS[c]} <small>({b.weight}%)</small></td>
                    <td><div className="bar" title={`${pct}%`}><i style={{ width: `${pct}%` }} /></div><small>{b.possible ? `${pct}%` : 'No aplica'}</small></td>
                    <td className="mono">{b.earned}/{b.possible}</td>
                    <td className="mono">{b.weighted}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {ev.improperConduct.length > 0 && <small>Penalización por conducta indebida aplicada: {Math.min(12, ev.improperConduct.length * 3)} pts.</small>}
        </div>

        <div className="sec grid g2">
          <div>
            <h2>Fortalezas</h2>
            {ev.strengths.length ? <ul>{ev.strengths.map((s) => <li key={s}>{s}</li>)}</ul> : <p className="muted">Sin competencias con desempeño ≥ 80%.</p>}
            <h2 style={{ marginTop: 14 }}>Decisiones acertadas</h2>
            {ev.goodDecisions.length ? <ul>{ev.goodDecisions.map((s) => <li key={s}>{s}</li>)}</ul> : <p className="muted">—</p>}
          </div>
          <div>
            <h2>Errores detectados</h2>
            {ev.errors.length ? <ul>{ev.errors.map((s) => <li key={s}>{s}</li>)}</ul> : <p className="muted">—</p>}
            <h2 style={{ marginTop: 14 }}>Decisiones incorrectas u omitidas</h2>
            {ev.badDecisions.length ? <ul>{ev.badDecisions.map((s) => <li key={s}>{s}</li>)}</ul> : <p className="muted">—</p>}
          </div>
        </div>

        <div className="sec grid g2">
          <div>
            <h2>Información obtenida</h2>
            {ev.infoObtained.length ? <ul>{ev.infoObtained.map((f) => <li key={f.id}>{f.label} <small className="mono">({fmtDuration(f.t)})</small></li>)}</ul> : <p className="muted">—</p>}
          </div>
          <div>
            <h2>Información que omitió obtener</h2>
            {ev.infoMissed.length ? <ul>{ev.infoMissed.map((f) => <li key={f.id}>{f.label}{f.critical && <b style={{ color: '#b91c1c' }}> · crítica</b>}</li>)}</ul> : <p className="muted">Obtuvo toda la información disponible.</p>}
          </div>
        </div>

        <div className="sec">
          <h2>Recomendaciones de capacitación</h2>
          {ev.recommendations.length ? <ul>{ev.recommendations.map((s) => <li key={s}>{s}</li>)}</ul> : <p className="muted">Mantener práctica periódica en escenarios de mayor dificultad.</p>}
          {ev.reinforcement && <div className="reinf" style={{ marginTop: 10 }}><b>Reforzamiento recomendado:</b> {ev.reinforcement}</div>}
        </div>

        <div className="sec">
          <h2>Criterios evaluados</h2>
          <table>
            <thead><tr><th></th><th>Criterio</th><th>Competencia</th><th>Pts</th></tr></thead>
            <tbody>{ev.criteria.map((c) => <tr key={c.id}><td>{c.earned ? '✔' : '✘'}</td><td>{c.label}</td><td>{COMPETENCY_LABELS[c.competency]}</td><td className="mono">{c.earned ? c.points : 0}/{c.points}</td></tr>)}</tbody>
          </table>
        </div>

        <div className="sec">
          <h2>Resumen de cierre del participante</h2>
          <p style={{ whiteSpace: 'pre-wrap' }}>{r.state.closureSummary || <span className="muted">No capturó resumen.</span>}</p>
        </div>

        <div className="sec">
          <h2>Transcripción de la conversación</h2>
          {r.transcriptPurged && <p className="muted">Contenido depurado conforme a la política de retención.</p>}
          <table className="tline"><tbody>
            {transcript.map((e, i) => { const d = describe(e, sc); return <tr key={i}><td className="mono" style={{ width: 52 }}>{fmtDuration(e.t)}</td><td style={{ width: 150 }}><b>{d.tipo}</b></td><td>{d.texto}</td></tr>; })}
          </tbody></table>
        </div>

        <div className="sec">
          <h2>Línea de tiempo de los acontecimientos</h2>
          <table className="tline"><tbody>
            {r.state.timeline.filter((e) => e.kind !== 'participant' && e.kind !== 'character').map((e, i) => { const d = describe(e, sc); return <tr key={i}><td className="mono" style={{ width: 52 }}>{fmtDuration(e.t)}</td><td style={{ width: 150 }}><b>{d.tipo}</b></td><td>{d.texto}</td></tr>; })}
          </tbody></table>
        </div>
        <p className="muted" style={{ fontSize: 11, marginTop: 20 }}>Documento de capacitación. Personajes y datos ficticios. Confidencial — uso interno de Seguridad Patrimonial. ID {r.id}</p>
      </article>
    </div>
  );
}
