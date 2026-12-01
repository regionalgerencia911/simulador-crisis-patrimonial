import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { DIFF_LABELS, MODALITY_LABELS, Modal, RiskBadge } from '../components/Layout';
import { getActions } from '../engine/engine';
import { POSITION_LABELS, type Difficulty, type Scenario } from '../engine/types';
import { validateScenario } from '../engine/validate';
import { useAuth } from '../lib/auth';
import { repo } from '../lib/config';
import { useCatalog } from '../lib/hooks';
import type { CatalogItem } from '../scenarios';
import { esc13 } from '../scenarios/esc13-extorsion-telefonica';

function download(name: string, obj: unknown) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' }));
  a.download = name;
  a.click();
}

export default function Scenarios() {
  const { user, can } = useAuth();
  const nav = useNavigate();
  const { data, loading, reload } = useCatalog();
  const [open, setOpen] = useState<CatalogItem | null>(null);
  const [importing, setImporting] = useState(false);
  const [json, setJson] = useState('');
  const [errors, setErrors] = useState<string[]>([]);
  const [diff, setDiff] = useState<Difficulty>('intermedio');
  const staff = can('admin', 'instructor');
  if (loading || !data) return <div className="empty">Cargando catálogo…</div>;

  const toggle = async (id: string, enable: boolean) => {
    const s = data.settings;
    const disabled = enable ? s.disabledScenarios.filter((x) => x !== id) : [...new Set([...s.disabledScenarios, id])];
    await repo.saveSettings({ ...s, disabledScenarios: disabled });
    if (user) await repo.audit({ id: user.id, name: user.name }, enable ? 'habilitar_escenario' : 'deshabilitar_escenario', id);
    setOpen(null);
    reload();
  };

  const doImport = async () => {
    setErrors([]);
    let parsed: unknown;
    try {
      parsed = JSON.parse(json);
    } catch {
      setErrors(['JSON inválido.']);
      return;
    }
    const v = validateScenario(parsed);
    if (!v.ok) return setErrors(v.errors);
    if (data.catalog.some((c) => c.id === v.scenario.id && c.source !== 'custom')) return setErrors(['Ya existe un escenario integrado con ese id.']);
    await repo.saveCustomScenario({ id: v.scenario.id, scenario: v.scenario, active: true, updatedAt: new Date().toISOString() });
    if (user) await repo.audit({ id: user.id, name: user.name }, 'importar_escenario', `${v.scenario.code} ${v.scenario.name}`);
    setImporting(false);
    setJson('');
    reload();
  };

  const isDisabled = (id: string) => data.settings.disabledScenarios.includes(id);
  const playableCount = data.catalog.filter((c) => c.playable).length;

  return (
    <div>
      <div className="row between">
        <div>
          <h1>Catálogo de escenarios</h1>
          <p className="muted">{data.catalog.length} escenarios · {playableCount} jugables · los demás están especificados y en desarrollo.</p>
        </div>
        {staff && (
          <div className="row">
            <button className="btn" onClick={() => download('plantilla-escenario.json', { ...esc13, id: 'mi-escenario', code: 'ESC-90', name: 'Mi escenario' })}>Descargar plantilla JSON</button>
            <button className="btn primary" onClick={() => setImporting(true)}>Crear / importar escenario</button>
          </div>
        )}
      </div>
      <div className="grid g3">
        {data.catalog.map((s) => (
          <div className="card" key={s.id} style={{ cursor: 'pointer', opacity: s.playable ? 1 : 0.78 }} onClick={() => setOpen(s)} role="button" tabIndex={0} onKeyDown={(e) => e.key === 'Enter' && setOpen(s)}>
            <div className="row between"><span className="mono muted">{s.code}</span><RiskBadge risk={s.risk} /></div>
            <h2 style={{ marginTop: 6 }}>{s.name}</h2>
            <p className="muted" style={{ fontSize: 13 }}>{s.summary}</p>
            <div className="row">
              {s.playable ? <span className="badge green">Jugable</span> : s.source === 'spec' ? <span className="badge">En desarrollo</span> : <span className="badge amber">Deshabilitado</span>}
              {s.source === 'custom' && <span className="badge blue">Personalizado</span>}
              <span className="badge">{s.durationMin} min</span>
            </div>
          </div>
        ))}
      </div>

      {open && (
        <Modal title={`${open.code} · ${open.name}`} onClose={() => setOpen(null)}>
          <p>{open.summary}</p>
          <p className="muted" style={{ fontSize: 13 }}>Puestos recomendados: {open.recommendedPositions.map((p) => POSITION_LABELS[p]).join(', ')}</p>
          <h3>Contexto inicial (lo que conoce el participante)</h3>
          <p>{open.briefing}</p>
          <h3>Objetivos operativos</h3>
          <ul>{open.objectives.map((o) => <li key={o}>{o}</li>)}</ul>
          {staff && (open.source === 'spec' ? (
            <>
              <h3>Personajes</h3><ul>{open.characters.map((c) => <li key={c.name}>{c.name} — {c.role}</li>)}</ul>
              <h3>Información oculta</h3><ul>{open.hiddenInfo.map((x) => <li key={x}>{x}</li>)}</ul>
              <h3>Eventos previstos</h3><ul>{open.plannedEvents.map((x) => <li key={x}>{x}</li>)}</ul>
              <h3>Consecuencias</h3><ul>{open.consequences.map((x) => <li key={x}>{x}</li>)}</ul>
              <h3>Criterios</h3><ul>{open.criteria.map((x) => <li key={x}>{x}</li>)}</ul>
              <h3>Errores críticos</h3><ul>{open.criticalErrors.map((x) => <li key={x.label}><b>{x.label}:</b> {x.justification}</li>)}</ul>
              <h3>Cierre</h3><p>{open.closure}</p>
              <div className="banner info">Escenario especificado; su lógica interactiva se implementará en la siguiente fase. No puede iniciarse todavía.</div>
            </>
          ) : (
            <ScenarioDetail s={open as Scenario} />
          ))}
          {staff && open.source !== 'spec' && (
            <div className="row" style={{ marginTop: 14 }}>
              {open.playable && (
                <>
                  <select style={{ width: 'auto' }} value={diff} onChange={(e) => setDiff(e.target.value as Difficulty)} aria-label="Dificultad">{Object.entries(DIFF_LABELS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}</select>
                  <button className="btn primary" onClick={() => nav(`/practica/${open.id}?d=${diff}&m=llamada`)}>Practicar</button>
                </>
              )}
              <button className="btn" onClick={() => download(`${open.id}.json`, Object.fromEntries(Object.entries(open).filter(([k]) => k !== 'source')))}>Exportar JSON</button>
              {open.source === 'builtin' && (isDisabled(open.id) ? <button className="btn success" onClick={() => toggle(open.id, true)}>Habilitar</button> : <button className="btn danger" onClick={() => toggle(open.id, false)}>Deshabilitar</button>)}
              {open.source === 'custom' && <button className="btn danger" onClick={async () => { await repo.deleteCustomScenario(open.id); if (user) await repo.audit({ id: user.id, name: user.name }, 'eliminar_escenario', open.id); setOpen(null); reload(); }}>Eliminar</button>}
            </div>
          )}
        </Modal>
      )}

      {importing && (
        <Modal title="Crear o importar escenario (JSON)" onClose={() => setImporting(false)}>
          <p className="muted" style={{ fontSize: 13 }}>
            Descargue la plantilla o exporte un escenario existente, edítelo y péguelo aquí. Se validan las referencias entre personajes, hechos, reglas, eventos y acciones antes de guardarlo. Consulte docs/ESCENARIOS.md.
          </p>
          <textarea rows={14} className="mono" style={{ fontSize: 12 }} value={json} onChange={(e) => setJson(e.target.value)} placeholder='{ "id": "mi-escenario", ... }' />
          {errors.length > 0 && <div className="banner" style={{ marginTop: 8 }}><b>Errores:</b><ul style={{ margin: 0 }}>{errors.map((e) => <li key={e}>{e}</li>)}</ul></div>}
          <div className="row" style={{ marginTop: 10 }}><button className="btn primary" onClick={doImport} disabled={!json.trim()}>Validar y guardar</button></div>
        </Modal>
      )}
    </div>
  );
}

function ScenarioDetail({ s }: { s: Scenario }) {
  const actions = getActions(s);
  const label = (id: string) => actions.find((a) => a.id === id)?.label ?? id;
  return (
    <>
      <h3>Notas del instructor (información oculta)</h3>
      <p style={{ fontSize: 13 }}>{s.instructorNotes}</p>
      <h3>Personajes</h3>
      <ul>{s.characters.map((c) => <li key={c.id}><b>{c.name}</b> — {c.role}</li>)}</ul>
      <h3>Modalidades</h3><p>{s.modalities.map((m) => MODALITY_LABELS[m]).join(', ')}</p>
      <h3>Acciones esperadas</h3><ul>{s.expectedActions.map((x) => <li key={x}>{x}</li>)}</ul>
      <h3>Acciones prohibidas</h3><ul>{s.prohibitedActions.map((x) => <li key={x}>{x}</li>)}</ul>
      <h3>Eventos ({s.events.length})</h3>
      <ul style={{ fontSize: 13 }}>{s.events.map((e) => <li key={e.id}>{e.title}{e.at !== undefined ? ` · ${e.at}s` : ''}{e.difficulty ? ` · ${e.difficulty.map((d) => DIFF_LABELS[d]).join('/')}` : ''}</li>)}</ul>
      <h3>Escalamiento / estabilización / cierre</h3>
      <p style={{ fontSize: 13 }}><b>Escala</b> al riesgo ≥ {s.escalation.threshold}: {s.escalation.description}<br /><b>Estabiliza:</b> {s.stabilization}<br /><b>Cierre:</b> {s.closure}</p>
      <h3>Criterios ({s.criteria.length})</h3>
      <ul style={{ fontSize: 13 }}>{s.criteria.map((c) => <li key={c.id}>{c.label} ({c.points} pts)</li>)}</ul>
      <h3>Errores críticos</h3>
      <ul style={{ fontSize: 13 }}>{s.criticalErrors.map((c) => <li key={c.id}><b>{c.label}:</b> {c.justification}</li>)}</ul>
      <h3>Desenlaces</h3>
      <ul style={{ fontSize: 13 }}>{s.outcomes.map((o) => <li key={o.id}><b>{o.label}</b> ({o.severity})</li>)}</ul>
      <small>Acciones de consola relevantes: {[...new Set(s.rules.filter((r) => r.when.action).map((r) => label(r.when.action!)))].join(', ')}</small>
    </>
  );
}
