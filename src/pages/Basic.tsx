import { useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { DIFF_LABELS, MODALITY_LABELS, RiskBadge } from '../components/Layout';
import { useAuth } from '../lib/auth';
import { DEMO_MODE, repo } from '../lib/config';
import { fmtDate, useAsync, useCatalog } from '../lib/hooks';
import { DEMO_PROFILES } from '../lib/repo';
import { ROLE_LABELS } from '../lib/models';

export function Login() {
  const { user, signIn, signInDemo } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/" replace />;
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await signIn(email.trim(), password);
    } catch (x) {
      setErr((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="login">
      <div className="card">
        <div className="brand" style={{ padding: '0 0 14px' }}>
          <div className="brand-mark">CSE</div>
          <div>
            <b style={{ fontSize: 15 }}>Centro de Simulación y Evaluación de Crisis Patrimoniales</b>
            <span>Seguridad Patrimonial · Capacitación</span>
          </div>
        </div>
        {DEMO_MODE ? (
          <>
            <div className="banner" style={{ marginBottom: 14 }}>
              <b>Modo demostración.</b> Supabase no está configurado: no hay autenticación real y los datos se guardan solo en este navegador. Seleccione un usuario de prueba.
            </div>
            {DEMO_PROFILES.slice(0, 4).map((p) => (
              <button key={p.id} className="btn demo-user" onClick={() => signInDemo(p.id)}>
                <span>{p.name}</span>
                <span className="badge">{ROLE_LABELS[p.role]}</span>
              </button>
            ))}
          </>
        ) : (
          <form onSubmit={submit}>
            <div className="field"><label htmlFor="em">Correo corporativo</label><input id="em" type="email" autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} required /></div>
            <div className="field"><label htmlFor="pw">Contraseña</label><input id="pw" type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required /></div>
            {err && <div className="banner" style={{ marginBottom: 10 }}>{err}</div>}
            <button className="btn primary" style={{ width: '100%' }} disabled={busy}>{busy ? 'Ingresando…' : 'Iniciar sesión'}</button>
            <p className="muted" style={{ fontSize: 12, marginTop: 12 }}>Las cuentas son creadas por el Administrador. Acceso restringido a personal autorizado.</p>
          </form>
        )}
      </div>
    </div>
  );
}

export function Home() {
  const { user, can } = useAuth();
  if (!user) return null;
  if (can('admin', 'instructor', 'gerente')) return <Navigate to="/panel" replace />;
  return <Navigate to="/mis-evaluaciones" replace />;
}

export function MyAssignments() {
  const { user } = useAuth();
  const cat = useCatalog();
  const { data, loading } = useAsync(async () => {
    const [a, r] = await Promise.all([repo.listAssignments({ participantId: user!.id }), repo.listResults({ participantId: user!.id })]);
    return { a, r };
  }, [user?.id]);
  if (loading || cat.loading || !data) return <div className="empty">Cargando…</div>;
  const pending = data.a.filter((a) => a.status !== 'completada');
  return (
    <div>
      <h1>Mis evaluaciones</h1>
      <p className="muted">Ejercicios asignados por su instructor. Al iniciar recibirá una comunicación entrante; no conocerá de antemano los acontecimientos.</p>
      <h3 style={{ marginTop: 18 }}>Pendientes</h3>
      {pending.length === 0 && <div className="empty">No tiene evaluaciones pendientes.</div>}
      <div className="grid g2">
        {pending.map((a) => {
          const sc = cat.data?.find(a.scenarioId);
          return (
            <div className="card" key={a.id}>
              <div className="row between">
                <b>{sc ? `${sc.code} · ${sc.category}` : a.scenarioId}</b>
                {sc && <RiskBadge risk={sc.risk} />}
              </div>
              <p className="muted" style={{ marginTop: 6 }}>
                {DIFF_LABELS[a.difficulty]} · {MODALITY_LABELS[a.modality]} · {a.durationMin} min{a.isRecovery ? ' · Recuperación' : ''}
                {a.dueDate ? ` · Fecha límite ${a.dueDate}` : ''}
              </p>
              {a.status === 'en_curso' && <p className="badge amber">Iniciada sin concluir</p>}
              {sc?.playable ? (
                <Link className="btn primary" to={`/simulacion/${a.id}`}>Iniciar ejercicio</Link>
              ) : (
                <span className="muted">Escenario no disponible</span>
              )}
            </div>
          );
        })}
      </div>
      <h3 style={{ marginTop: 22 }}>Historial</h3>
      {data.r.length === 0 ? (
        <div className="empty">Aún no tiene resultados.</div>
      ) : (
        <div className="card table-wrap">
          <table>
            <thead><tr><th>Fecha</th><th>Escenario</th><th>Calificación</th><th>Resultado</th><th></th></tr></thead>
            <tbody>
              {data.r.map((r) => (
                <tr key={r.id}>
                  <td>{fmtDate(r.endedAt)}</td>
                  <td>{r.scenarioName}</td>
                  <td className="mono">{r.score}</td>
                  <td>{r.passed ? <span className="badge green">Aprobado</span> : <span className="badge red">No aprobado</span>}</td>
                  <td><Link to={`/reporte/${r.id}`}>Ver reporte</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
